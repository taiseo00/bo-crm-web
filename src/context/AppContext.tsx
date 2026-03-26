import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User, Issue, MeetingAgenda, Internalization, ClosedTicket, Notification, LoginResult } from '../types';
import { IssueStatus, Rank, getIssueStatusLabel } from '../types';
import { loginApi } from '../api/auth';
import { cmsFetchMe, cmsSyncUser, gatewayApi, parseOne } from '../api';
import { notificationApi } from '../api/notification';
import { invalidateOnStatusChange } from '../query/invalidateDashboard';
import { toast } from 'react-toastify';
import { subscribeNotificationSse, closeNotificationSse } from '../notifications/notificationSse';

interface AppContextType {
  // Auth
  user: User | null;
  users: User[]; // 모든 사용자 목록
  login: (username: string, password: string) => Promise<LoginResult>;
  logout: () => void;
  isAuthenticated: boolean;

  // Issues
  issues: Issue[];
  addIssue: (
    issue: Omit<Issue, 'id' | 'createdAt' | 'updatedAt' | 'status'> & { initialStatus?: IssueStatus },
    issueId: string
  ) => void;
  updateIssue: (issueId: string, issueData: Partial<Issue>) => void;
  deleteIssue: (issueId: string) => void;
  updateIssueStatus: (issueId: string, status: IssueStatus, closedReason?: string) => void;
  reopenTicket: (closedTicketId: string) => void;

  // Meeting Agendas
  meetingAgendas: MeetingAgenda[];
  addMeetingAgenda: (agenda: Omit<MeetingAgenda, 'id'>) => void;

  // Internalizations
  internalizations: Internalization[];
  addInternalization: (internalization: Omit<Internalization, 'id'>) => void;

  // Closed Tickets (완료된 이슈 보관)
  closedTickets: ClosedTicket[];

  // Notifications
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, 'id' | 'createdAt' | 'read'>) => void;
  markNotificationAsRead: (notificationId: string) => void;
  markAllNotificationsAsRead: () => void;

  // 전역 이슈 상세 모달 (알림 클릭 등)
  openIssueId: string | null;
  setOpenIssueId: (issueId: string | null) => void;

  updateUserLinkedEmail: (userId: string, email: string) => Promise<void>;
  updatePassword: (userId: string, currentPassword: string, newPassword: string) => Promise<{ success: boolean; message?: string }>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// 더미 데이터 제거 - API 데이터만 사용
const EMPTY_USERS: User[] = [];

// 더미 이슈 데이터 제거
const EMPTY_ISSUES: Issue[] = [];
const EMPTY_MEETING_AGENDAS: MeetingAgenda[] = [];
const EMPTY_INTERNALIZATIONS: Internalization[] = [];

interface AppProviderProps {
  children: ReactNode;
}

function loadUserFromStorage(): User | null {
  try {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (!token || !savedUser || savedUser === 'undefined') return null;
    return JSON.parse(savedUser) as User;
  } catch {
    return null;
  }
}

export const AppProvider: React.FC<AppProviderProps> = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(loadUserFromStorage);
  const [issues, setIssues] = useState<Issue[]>(EMPTY_ISSUES);
  const [meetingAgendas, setMeetingAgendas] = useState<MeetingAgenda[]>(EMPTY_MEETING_AGENDAS);
  const [internalizations, setInternalizations] = useState<Internalization[]>(EMPTY_INTERNALIZATIONS);
  const [closedTickets, setClosedTickets] = useState<ClosedTicket[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [openIssueId, setOpenIssueId] = useState<string | null>(null);

  // 알림 복구 (user/token은 loadUserFromStorage에서 초기 로드)
  useEffect(() => {
    const savedNotifications = localStorage.getItem('notifications');
    if (savedNotifications && savedNotifications !== 'undefined') {
      try {
        const parsed = JSON.parse(savedNotifications);
        setNotifications(parsed.map((n: any) => ({
          ...n,
          createdAt: new Date(n.createdAt)
        })));
      } catch (e) {
        console.error('Failed to parse notifications:', e);
      }
    }
  }, []);

  // 로그인 유지 시 user/list에서 roleDisplay, userSid 갱신 (localStorage 복원 사용자는 누락될 수 있음)
  useEffect(() => {
    if (!user?.id) return;
    const needsRefresh = !user.roleDisplay || user.userSid == null;
    if (!needsRefresh) return;
    gatewayApi.getUserByUserId(user.id)
      .then((res) => {
        if (import.meta.env.DEV) console.log('[user/list] getUserByUserId 응답 raw:', res.data);
        const found = parseOne<{ userId?: string; role?: string; userSid?: number; sid?: number; id?: number }>(res.data);
        if (import.meta.env.DEV) console.log('[user/list] parseOne 결과:', found);
        if (found) {
          const apiRole = found.role ? String(found.role).trim() : undefined;
          const sid = found.userSid ?? found.sid ?? found.id;
          setUser((prev) => {
            if (!prev) return null;
            const updated = {
              ...prev,
              ...(apiRole && { roleDisplay: apiRole }),
              ...(sid != null && { userSid: sid }),
            };
            localStorage.setItem('user', JSON.stringify(updated));
            return updated;
          });
        }
      })
      .catch(() => {});
  }, [user?.id, user?.roleDisplay, user?.userSid]);

  // CMS 마스터 등 app_user 갱신 (로그인 직후 동기화 외에도 DB 변경 반영)
  useEffect(() => {
    if (!localStorage.getItem('token')) return;
    let cancelled = false;
    cmsFetchMe()
      .then((me) => {
        if (cancelled) return;
        setUser((prev) => {
          if (!prev) return null;
          const next = { ...prev, isMaster: me.master };
          localStorage.setItem('user', JSON.stringify(next));
          return next;
        });
      })
      .catch(() => {
        /* 미동기화·만료 토큰 등은 무시 */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 일주일 지난 이슈를 자동으로 회의 안건으로 이동
  useEffect(() => {
    const checkUnresolvedIssues = () => {
      const now = new Date();
      const oneWeekInMs = 7 * 24 * 60 * 60 * 1000;

      setIssues(prevIssues => {
        const issuesToMoveToMeeting: Array<{ issueId: string; issueTitle: string }> = [];
        
        const updatedIssues = prevIssues.map(issue => {
          // 이미 완료되었거나 회의 예정 상태인 이슈는 제외
          if (
            issue.status === IssueStatus.RESOLVED ||
            issue.status === IssueStatus.MEETING
          ) {
            return issue;
          }

          // 등록일로부터 일주일이 지났는지 확인
          const createdAt = new Date(issue.createdAt).getTime();
          const daysSinceCreation = (now.getTime() - createdAt) / oneWeekInMs;

          if (daysSinceCreation >= 7) {
            // 일주일이 지났으므로 회의 예정 상태로 변경
            issuesToMoveToMeeting.push({
              issueId: issue.id,
              issueTitle: issue.title
            });

            return {
              ...issue,
              status: IssueStatus.MEETING,
              updatedAt: now,
              meetingDate: now
            };
          }

          return issue;
        });

        // 회의 안건으로 추가할 이슈들이 있으면 추가
        if (issuesToMoveToMeeting.length > 0) {
          setMeetingAgendas(prevAgendas => {
            const newAgendas = issuesToMoveToMeeting
              .filter(({ issueId }) => !prevAgendas.find(a => a.issueId === issueId))
              .map(({ issueId, issueTitle }) => ({
                id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
                issueId,
                issueTitle,
                status: 'pending' as const,
                meetingDate: now
              }));
            
            return [...prevAgendas, ...newAgendas];
          });
        }

        // 변경사항이 있는지 확인
        const hasChanges = updatedIssues.some((issue, index) => 
          issue.status !== prevIssues[index]?.status
        );

        return hasChanges ? updatedIssues : prevIssues;
      });
    };

    // 초기 체크
    checkUnresolvedIssues();

    // 매 시간마다 체크 (또는 더 자주 체크하려면 간격을 줄일 수 있음)
    const interval = setInterval(checkUnresolvedIssues, 60 * 60 * 1000); // 1시간마다

    return () => clearInterval(interval);
  }, []);

  const clearLoginSession = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    setUser(null);
  };

  const login = async (username: string, password: string): Promise<LoginResult> => {
    try {
      const res = await loginApi(username, password);
      const token = res.accessToken;
      if (!token) return { ok: false, reason: 'invalid_credentials' };

      localStorage.setItem('token', token);

      // /gateway/sis-api-op/user/list 호출하여 userName으로 프로필 매핑
      let user: User = {
        id: username,
        username,
        name: res.userName || username,
        email: '',
        department: '',
        role: 'user',
        rank: 'SAWON',
      };

      try {
        const userRes = await gatewayApi.getUserByUserId(username);
        const found = parseOne<{ userSid?: number; sid?: number; userId?: string; userName?: string; company?: string; position?: string; email?: string; role?: string; phoneNumber?: string }>(userRes.data);
        if (found && String(found.userId ?? '').trim() === (username ?? '').trim()) {
          const roleMap: Record<string, User['role']> = { 작업자: 'user', 관리자: 'admin', 총괄관리자: 'super_admin', '최고 관리자': 'super_admin', 게스트: 'guest' };
          const rankMap: Record<string, User['rank']> = { 사원: 'SAWON', 주임: 'JUIM', 대리: 'DAERI', 과장: 'GWAJANG', 차장: 'CHAJANG', 부장: 'BUJANG', 상무: 'SANGMU', 이사: 'ISA', 실장: 'SILJANG', 대표: 'DAEPIO' };
          const apiRole = found.role ? String(found.role).trim() : undefined;
          user = {
            id: String(found.userId ?? username),
            username: String(found.userId ?? username),
            name: String(found.userName ?? res.userName ?? username),
            email: String(found.email ?? '').replace(/^-$/, ''),
            department: String(found.company ?? '').replace(/^-$/, ''),
            role: roleMap[apiRole ?? ''] ?? 'user',
            rank: rankMap[found.position ?? ''] ?? 'SAWON',
            roleDisplay: apiRole || undefined,
            position: found.position ? String(found.position) : undefined,
            phoneNumber: found.phoneNumber ? String(found.phoneNumber) : undefined,
            userSid: found.userSid ?? found.sid,
          };
        }
      } catch {
        // user/list 실패 시 기본 user 유지
      }

      try {
        const cms = await cmsSyncUser({
          loginId: user.id,
          name: user.name,
          email: user.email || '',
          ...(user.userSid != null ? { userSid: user.userSid } : {}),
        });
        if (!cms.active) {
          clearLoginSession();
          return { ok: false, reason: 'inactive' };
        }
        user = { ...user, isMaster: cms.master };
      } catch (err: unknown) {
        const ax = err as { response?: { status?: number; data?: { message?: string } } };
        const status = ax.response?.status;
        const msg = String(ax.response?.data?.message ?? '');
        const isInactiveForbidden =
          status === 403 && (msg.includes('비활성') || /inactive/i.test(msg));
        if (isInactiveForbidden) {
          clearLoginSession();
          return { ok: false, reason: 'inactive' };
        }
        user = { ...user, isMaster: false };
        if (import.meta.env.DEV) console.warn('[CMS] /users/sync 실패 — isMaster는 false로 둡니다.');
      }

      setUser(user);
      localStorage.setItem('user', JSON.stringify(user));
      if (password) {
        localStorage.setItem(`itm_password_${user.id}`, password);
      }
      return { ok: true };
    } catch {
      clearLoginSession();
      return { ok: false, reason: 'invalid_credentials' };
    }
  };

  const logout = () => {
    closeNotificationSse();
    setUser(null);
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    localStorage.removeItem('refreshToken');
    window.location.href = '/cms/login';
  };

  const addIssue = (
    issueData: Omit<Issue, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'cc' | 'readLevel'> & {
      cc?: Array<{ id: string; name: string }>;
      readLevel: Rank;
      /** AS 등록 등 초기 상태(미지정 시 이슈 제기) */
      initialStatus?: IssueStatus;
    },
    issueId: string
  ) => {
    const { initialStatus, ...rest } = issueData;
    const newIssue: Issue = {
      ...rest,
      id: issueId,
      status: initialStatus ?? IssueStatus.PENDING,
      cc: issueData.cc || [],
      readLevel: issueData.readLevel,
      createdAt: new Date(),
      updatedAt: new Date()
    };
    setIssues(prev => [newIssue, ...prev]);

    // 알림 전송: 이슈 참조자들에게 이슈 생성 알림
    const notifyUsers = (issueData.cc || []).map(cc => cc.id);
    notifyUsers.forEach(userId => {
      addNotification({
        type: 'TICKET_CREATED',
        title: '새로운 이슈가 생성되었습니다',
        message: `${issueData.reporterName}님이 "${newIssue.title}" 이슈를 생성했습니다.`,
        issueId,
        issueTitle: newIssue.title,
        userId
      });
    });
  };

  // 이슈 종료 상태인지 확인
  const isClosedStatus = (status: IssueStatus): boolean => {
    return status === IssueStatus.RESOLVED || status === IssueStatus.AS_COMPLETE;
  };

  // 이슈를 보관소에 추가하는 함수
  const archiveTicket = (issue: Issue, finalStatus: IssueStatus, closedReason?: string, source: 'issue' | 'meeting' = 'issue', meetingAgendaId?: string) => {
    setClosedTickets(prev => {
      // 이미 보관된 이슈인지 확인 (중복 방지)
      const existingTicket = prev.find(t => t.issueId === issue.id && t.finalStatus === finalStatus);
      if (existingTicket) {
        return prev; // 이미 보관된 경우 스킵
      }

      const closedTicket: ClosedTicket = {
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        issueId: issue.id,
        issueTitle: issue.title,
        issueDescription: issue.description,
        finalStatus,
        closedDate: new Date(),
        closedReason,
        source,
        priority: issue.priority,
        reporterId: issue.reporterId,
        reporterName: issue.reporterName,
        assigneeId: issue.assigneeId,
        assigneeName: issue.assigneeName,
        cc: issue.cc,
        category: issue.category,
        createdAt: issue.createdAt,
        meetingAgendaId,
        meetingDate: issue.meetingDate
      };

      return [closedTicket, ...prev];
    });
  };

  const updateIssueStatus = (issueId: string, status: IssueStatus, closedReason?: string) => {
    // 먼저 현재 이슈 정보를 가져옴
    const currentIssue = issues.find(i => i.id === issueId);
    if (!currentIssue) return;

    const oldStatus = currentIssue.status;
    
    // 상태가 실제로 변경되지 않았다면 알림을 보내지 않음
    if (oldStatus === status) return;

    // 알림 전송: 상태가 변경된 경우 참조자들에게 알림 (setIssues 밖에서 실행)
    const statusText = getIssueStatusLabel(status);

    const notifyUsers = [
      currentIssue.reporterId, // 생성자
      ...(currentIssue.cc || []).map(cc => cc.id) // 참조자들
    ].filter((id, index, self) => self.indexOf(id) === index); // 중복 제거

    notifyUsers.forEach(userId => {
      addNotification({
        type: 'STATUS_CHANGED',
        title: '이슈 상태가 변경되었습니다',
        message: `"${currentIssue.title}" 이슈의 상태가 "${statusText}"로 변경되었습니다.`,
        issueId: currentIssue.id,
        issueTitle: currentIssue.title,
        userId
      });
    });

    // 이슈 상태 업데이트
    setIssues(prev => prev.map(issue => {
      if (issue.id === issueId) {
        const updatedIssue = {
          ...issue,
          status,
          updatedAt: new Date()
        };

        // 상태 변경에 따른 추가 처리
        if (status === IssueStatus.MEETING && !updatedIssue.meetingDate) {
          updatedIssue.meetingDate = new Date();
        }
        if (
          (status === IssueStatus.RESOLVED || status === IssueStatus.AS_COMPLETE) &&
          !updatedIssue.resolvedDate
        ) {
          updatedIssue.resolvedDate = new Date();
        }

        // 회의 안건으로 추가
        if (status === IssueStatus.MEETING) {
          const existingAgenda = meetingAgendas.find(a => a.issueId === issueId);
          if (!existingAgenda) {
            setMeetingAgendas(prev => [...prev, {
              id: Date.now().toString(),
              issueId: issue.id,
              issueTitle: issue.title,
              status: 'pending',
              meetingDate: new Date()
            }]);
          }
        }

        // 종료 상태로 변경된 경우 이슈 보관
        if (isClosedStatus(status)) {
          archiveTicket(updatedIssue, status, closedReason, 'issue');
        }

        return updatedIssue;
      }
      return issue;
    }));
  };

  const updateIssue = (issueId: string, issueData: Partial<Issue>) => {
    setIssues(prev => prev.map(issue => {
      if (issue.id === issueId) {
        return {
          ...issue,
          ...issueData,
          updatedAt: new Date()
        };
      }
      return issue;
    }));
  };

  const deleteIssue = (issueId: string) => {
    setIssues(prev => prev.filter(issue => issue.id !== issueId));
    // 관련된 회의 안건도 삭제
    setMeetingAgendas(prev => prev.filter(agenda => agenda.issueId !== issueId));
    // 관련된 내재화도 삭제
    setInternalizations(prev => prev.filter(internalization => internalization.issueId !== issueId));
  };

  // 이슈 재오픈 함수
  const reopenTicket = (closedTicketId: string) => {
    // closedTickets에서 이슈 찾기
    const closedTicket = closedTickets.find(t => t.id === closedTicketId);
    if (!closedTicket) return;

    // issues에 이미 존재하는지 확인
    const existingIssue = issues.find(i => i.id === closedTicket.issueId);
    const reopenDate = new Date();
    if (existingIssue) {
      // 이미 존재하면 reopened 플래그 설정하고 상태를 PENDING으로 변경, 등록일을 재오픈 날짜로 변경
      updateIssue(closedTicket.issueId, { reopened: true, createdAt: reopenDate });
      updateIssueStatus(closedTicket.issueId, IssueStatus.PENDING);
    } else {
      // issues에 복원 (reopened 플래그 설정, 상태는 PENDING, 등록일은 재오픈 날짜)
      const reopenedIssue: Issue = {
        id: closedTicket.issueId,
        title: closedTicket.issueTitle,
        description: closedTicket.issueDescription,
        status: IssueStatus.PENDING,
        priority: closedTicket.priority,
        reporterId: closedTicket.reporterId,
        reporterName: closedTicket.reporterName,
        assigneeId: closedTicket.assigneeId,
        assigneeName: closedTicket.assigneeName,
        cc: closedTicket.cc,
        readLevel: Rank.SAWON, // 기본값 (실제로는 closedTicket에 저장되어야 함)
        createdAt: reopenDate,
        updatedAt: new Date(),
        meetingDate: closedTicket.meetingDate,
        category: closedTicket.category,
        relatedIssues: [],
        attachments: [],
        reopened: true
      };
      setIssues(prev => [reopenedIssue, ...prev]);
    }

    // closedTickets에서 제거
    setClosedTickets(prev => prev.filter(t => t.id !== closedTicketId));

    // 알림 전송
    const notifyUsers = [
      closedTicket.reporterId,
      ...(closedTicket.cc || []).map(cc => cc.id)
    ].filter((id, index, self) => self.indexOf(id) === index);

    notifyUsers.forEach(userId => {
      addNotification({
        type: 'STATUS_CHANGED',
        title: '이슈가 재오픈되었습니다',
        message: `"${closedTicket.issueTitle}" 이슈가 재오픈되었습니다.`,
        issueId: closedTicket.issueId,
        issueTitle: closedTicket.issueTitle,
        userId
      });
    });
  };

  const addMeetingAgenda = (agenda: Omit<MeetingAgenda, 'id'>) => {
    const newAgenda: MeetingAgenda = {
      ...agenda,
      id: Date.now().toString()
    };
    setMeetingAgendas(prev => [newAgenda, ...prev]);
  };

  const addInternalization = (internalization: Omit<Internalization, 'id'>) => {
    const newInternalization: Internalization = {
      ...internalization,
      id: Date.now().toString()
    };
    setInternalizations(prev => [newInternalization, ...prev]);
  };

  // 알림 관련 함수
  const addNotification = (notificationData: Omit<Notification, 'id' | 'createdAt' | 'read'>) => {
    const newNotification: Notification = {
      ...notificationData,
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      createdAt: new Date(),
      read: false
    };
    
    setNotifications(prev => {
      const updated = [newNotification, ...prev];
      localStorage.setItem('notifications', JSON.stringify(updated));
      return updated;
    });
  };

  const createSseCallback = (currentUser: User) => (data: unknown) => {
    const p = data as {
      notificationSid?: number;
      notificationTitle?: string;
      message?: string;
      timestamp?: string;
      description?: string;
      issueTitle?: string;
      issueSid?: number;
    };
    if (p?.notificationTitle || p?.message) {
      const issueId = p.issueSid != null ? String(p.issueSid) : undefined;
      addNotification({
        type: 'TICKET_CREATED',
        notificationSid: p.notificationSid,
        title: p.notificationTitle ?? '알림',
        message: p.message ?? '',
        issueId,
        issueSid: p.issueSid,
        issueTitle: p.issueTitle,
        userId: currentUser.id,
      });
      const toastMsg = p.message ?? p.notificationTitle ?? '알림';
      toast.info(toastMsg, { position: 'bottom-right' });
      invalidateOnStatusChange(queryClient);
      if (issueId) {
        queryClient.invalidateQueries({ queryKey: ['issue', 'detail', issueId] });
        queryClient.refetchQueries({ queryKey: ['issue', 'detail', issueId] });
      }
    }
  };

  // SSE 알림 구독 (로그인 시) - I006_IFD_002, I006_IFD_003
  useEffect(() => {
    if (!user) {
      closeNotificationSse();
      return;
    }
    const token = localStorage.getItem('token');
    if (!token) {
      // 로그인 직후 effect가 token 저장보다 먼저 실행될 수 있음 → 짧은 지연 후 재시도
      const t = setTimeout(() => {
        const retryToken = localStorage.getItem('token');
        if (retryToken) {
          subscribeNotificationSse(retryToken, createSseCallback(user));
        }
      }, 100);
      return () => clearTimeout(t);
    }
    const unsubscribe = subscribeNotificationSse(token, createSseCallback(user));
    return unsubscribe;
  }, [user]);

  const markNotificationAsRead = (notificationId: string) => {
    setNotifications(prev => {
      const updated = prev.map(n =>
        n.id === notificationId ? { ...n, read: true } : n
      );
      localStorage.setItem('notifications', JSON.stringify(updated));

      const target = prev.find(n => n.id === notificationId);
      if (target?.notificationSid != null) {
        notificationApi.markAsRead(target.notificationSid).catch((err) => {
          console.error('[알림 읽음 처리 실패]', err);
        });
      }

      return updated;
    });
  };

  const markAllNotificationsAsRead = () => {
    notificationApi.markAllAsRead().catch((err) => {
      console.error('[전체 알림 읽음 처리 실패]', err);
    });
    setNotifications(prev => {
      const updated = prev.map(n => ({ ...n, read: true }));
      localStorage.setItem('notifications', JSON.stringify(updated));
      return updated;
    });
  };

  // bo-sscm-op Position enum: valueOf()에 넘겨야 할 enum 이름
  const POSITION_KO_TO_ENUM: Record<string, string> = {
    '사원': 'STAFF',
    '주임': 'SUPERVISOR',
    '대리': 'ASSISTANT_MANAGER',
    '과장': 'MANAGER',
    '차장': 'DEPUTY_GENERAL_MANAGER',
    '부장': 'GENERAL_MANAGER',
    '이사': 'DIRECTOR',
    '상무': 'SENIOR_MANAGING_DIRECTOR',
    '전무': 'EXECUTIVE_MANAGING_DIRECTOR',
    '대표': 'CEO',
  };

  // sis-api-op는 role.description(한글)을 반환하지만 bo-sscm-op는 Role enum 이름("ROLE_SYSADMIN") 요구
  const ROLE_KO_TO_ENUM: Record<string, string> = {
    '최고 관리자': 'ROLE_SYSADMIN',
    '관리자': 'ROLE_ADMIN',
    '중간 관리자': 'ROLE_MODERATOR',
    '일반 사용자': 'ROLE_USER',
    '게스트': 'ROLE_GUEST',
    '작업자': 'ROLE_WORKER',
  };

  const updateUserLinkedEmail = async (userId: string, email: string) => {
    if (!user || user.id !== userId) return;
    const userSid = user.userSid;
    if (userSid == null) {
      console.warn('[이메일 연동] userSid가 없어 로컬만 업데이트합니다.');
      const updatedUser = { ...user, linkedEmail: email };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
      return;
    }
    try {
      // position: sis-api-op는 한글 설명값("과장")을 반환하지만 bo-sscm-op는 enum 이름("MANAGER") 요구
      const positionEnum = user.position
        ? (POSITION_KO_TO_ENUM[user.position] ?? user.position)
        : 'STAFF';
      // role: sis-api-op는 한글 설명값("최고 관리자")을 반환하지만 bo-sscm-op는 enum 이름("ROLE_SYSADMIN") 요구
      const rawRole = user.roleDisplay ?? '';
      const roleEnum = ROLE_KO_TO_ENUM[rawRole] ?? rawRole;
      if (!roleEnum) {
        throw new Error('role 정보가 없어 이메일 연동을 할 수 없습니다.');
      }
      await gatewayApi.updateUser(userSid, {
        userName: user.name,
        position: positionEnum,
        phoneNumber: user.phoneNumber ?? null,
        email,
        role: roleEnum,
      });
      const updatedUser = { ...user, email, linkedEmail: email };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
    } catch (err) {
      console.error('[이메일 연동] API 호출 실패:', err);
      throw err;
    }
  };

  const updatePassword = async (
    userId: string,
    _currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; message?: string }> => {
    if (!user || user.id !== userId) {
      return { success: false, message: '사용자 정보를 찾을 수 없습니다.' };
    }
    let userSid = user.userSid;
    console.log('[비밀번호 변경] user:', { id: user.id, userSid: user.userSid, hasUserSid: user.userSid != null });

    if (userSid == null) {
      console.log('[비밀번호 변경] userSid 없음, getUserByUserId로 재조회 시도');
      try {
        const userRes = await gatewayApi.getUserByUserId(user.id);
        console.log('[비밀번호 변경] getUserByUserId 응답 raw:', userRes.data);
        const found = parseOne<{ userSid?: number; sid?: number; id?: number }>(userRes.data);
        console.log('[비밀번호 변경] parseOne 결과:', found);
        const sid = found?.userSid ?? found?.sid ?? found?.id;
        if (sid != null) {
          const updatedUser = { ...user, userSid: sid };
          setUser(updatedUser);
          localStorage.setItem('user', JSON.stringify(updatedUser));
          userSid = sid;
          console.log('[비밀번호 변경] userSid 조회 성공:', userSid);
        }
      } catch (e) {
        console.error('[비밀번호 변경] getUserByUserId 실패:', e);
      }
    }

    if (userSid == null) {
      return { success: false, message: 'userSid가 없어 비밀번호 변경을 할 수 없습니다.' };
    }
    if (newPassword.length < 4) {
      return { success: false, message: '새 비밀번호는 4자 이상이어야 합니다.' };
    }
    const requestBody = { userPassword: newPassword };
    console.log('[비밀번호 변경] 요청 본문:', { requestBody });
    try {
      await gatewayApi.updatePassword(userSid, requestBody);
      return { success: true };
    } catch (err) {
      console.error('[비밀번호 변경] API 호출 실패:', err);
      return {
        success: false,
        message: (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? '비밀번호 변경에 실패했습니다.',
      };
    }
  };


  return (
    <AppContext.Provider
      value={{
        user,
        users: EMPTY_USERS,
        login,
        logout,
        isAuthenticated: !!user,
        issues,
        addIssue,
        updateIssue,
        deleteIssue,
        updateIssueStatus,
        reopenTicket,
        meetingAgendas,
        addMeetingAgenda,
        internalizations,
        addInternalization,
        closedTickets,
        notifications,
        addNotification,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        openIssueId,
        setOpenIssueId,
        updateUserLinkedEmail,
        updatePassword
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
