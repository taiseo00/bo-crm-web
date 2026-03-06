import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User, Issue, MeetingAgenda, Internalization, ClosedTicket, Notification } from '../types';
import { IssueStatus, Rank, getIssueStatusLabel } from '../types';
import { loginApi } from '../lib/authApi';
import { gatewayApi, parseOne } from '../lib/api/api';
import { invalidateOnStatusChange } from '../lib/invalidateDashboard';
import { toast } from 'react-toastify';
import { subscribeNotificationSse, closeNotificationSse } from '../lib/notificationSse';

interface AppContextType {
  // Auth
  user: User | null;
  users: User[]; // 모든 사용자 목록
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  isAuthenticated: boolean;

  // Issues
  issues: Issue[];
  addIssue: (issue: Omit<Issue, 'id' | 'createdAt' | 'updatedAt' | 'status'>) => void;
  updateIssue: (issueId: string, issueData: Partial<Issue>) => void;
  deleteIssue: (issueId: string) => void;
  updateIssueStatus: (issueId: string, status: IssueStatus, closedReason?: string) => void;
  updateIssueAssignee: (issueId: string, assigneeId: string, assigneeName: string) => void;
  reopenTicket: (closedTicketId: string) => void;

  // Meeting Agendas
  meetingAgendas: MeetingAgenda[];
  addMeetingAgenda: (agenda: Omit<MeetingAgenda, 'id'>) => void;
  updateMeetingAgenda: (agendaId: string, status: MeetingAgenda['status'], notes?: string) => void;

  // Internalizations
  internalizations: Internalization[];
  addInternalization: (internalization: Omit<Internalization, 'id'>) => void;
  updateInternalization: (internalizationId: string, status: Internalization['status'], reason?: string) => void;

  // Closed Tickets (완료된 이슈 보관)
  closedTickets: ClosedTicket[];

  // Notifications
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, 'id' | 'createdAt' | 'read'>) => void;
  markNotificationAsRead: (notificationId: string) => void;
  markAllNotificationsAsRead: () => void;
  updateUserLinkedEmail: (userId: string, email: string) => Promise<void>;
  updatePassword: (userId: string, currentPassword: string, newPassword: string) => Promise<{ success: boolean; message?: string }>;
  sendEmailNotification: (to: string, subject: string, body: string) => Promise<void>;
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

  // 로그인 유지 시 user/list에서 roleDisplay 갱신 (localStorage 복원 사용자는 roleDisplay 없음)
  useEffect(() => {
    if (!user?.id || user.roleDisplay) return;
    gatewayApi.getUserByUserId(user.id)
      .then((res) => {
        const found = parseOne<{ userId?: string; role?: string }>(res.data);
        if (found?.role) {
          const apiRole = String(found.role).trim();
          setUser((prev) => {
            if (!prev) return null;
            const updated = { ...prev, roleDisplay: apiRole };
            localStorage.setItem('user', JSON.stringify(updated));
            return updated;
          });
        }
      })
      .catch(() => {});
  }, [user?.id, user?.roleDisplay]);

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

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const res = await loginApi(username, password);
      const token = res.accessToken;
      if (!token) return false;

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
        const found = parseOne<{ userSid?: number; userId?: string; userName?: string; company?: string; position?: string; email?: string; role?: string; phoneNumber?: string }>(userRes.data);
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
            userSid: found.userSid,
          };
        }
      } catch {
        // user/list 실패 시 기본 user 유지
      }

      setUser(user);
      localStorage.setItem('user', JSON.stringify(user));
      if (password) {
        localStorage.setItem(`itm_password_${user.id}`, password);
      }
      return true;
    } catch {
      return false;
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

  const addIssue = (issueData: Omit<Issue, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'cc' | 'readLevel'> & { cc?: Array<{ id: string; name: string }>; readLevel: Rank }) => {
    const newIssue: Issue = {
      ...issueData,
      id: Date.now().toString(),
      status: IssueStatus.PENDING,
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
        issueId: newIssue.id,
        issueTitle: newIssue.title,
        userId
      });
    });
  };

  // 이슈 종료 상태인지 확인
  const isClosedStatus = (status: IssueStatus): boolean => {
    return status === IssueStatus.RESOLVED;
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
        if (status === IssueStatus.RESOLVED && !updatedIssue.resolvedDate) {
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

  const updateIssueAssignee = (issueId: string, assigneeId: string, assigneeName: string) => {
    setIssues(prev => prev.map(issue => {
      if (issue.id === issueId) {
        return {
          ...issue,
          assigneeId,
          assigneeName,
          updatedAt: new Date()
        };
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

  const updateMeetingAgenda = (agendaId: string, status: MeetingAgenda['status'], notes?: string) => {
    const agenda = meetingAgendas.find(a => a.id === agendaId);
    if (agenda) {
      const issue = issues.find(i => i.id === agenda.issueId);
      if (issue) {
        // 회의 안건 상태에 따라 관련 이슈 상태도 업데이트
        if (status === 'resolved') {
          updateIssueStatus(agenda.issueId, IssueStatus.RESOLVED, notes);
          // 회의 안건에서 완료된 경우 이슈 보관 (중복 방지를 위해 직접 보관)
          if (isClosedStatus(IssueStatus.RESOLVED)) {
            archiveTicket(issue, IssueStatus.RESOLVED, notes, 'meeting', agendaId);
          }
        }
      }
    }

    setMeetingAgendas(prev => prev.map(agenda => {
      if (agenda.id === agendaId) {
        return {
          ...agenda,
          status,
          notes
        };
      }
      return agenda;
    }));
  };

  const addInternalization = (internalization: Omit<Internalization, 'id'>) => {
    const newInternalization: Internalization = {
      ...internalization,
      id: Date.now().toString()
    };
    setInternalizations(prev => [newInternalization, ...prev]);
  };

  const updateInternalization = (internalizationId: string, status: Internalization['status'], reason?: string) => {
    setInternalizations(prev => prev.map(internalization => {
      if (internalization.id === internalizationId) {
        return {
          ...internalization,
          status,
          reason
        };
      }
      return internalization;
    }));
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

    // 이메일 알림 전송 (연동된 이메일이 있는 경우)
    const targetUser = EMPTY_USERS.find(u => u.id === notificationData.userId);
    if (targetUser?.linkedEmail) {
      sendEmailNotification(
        targetUser.linkedEmail,
        newNotification.title,
        newNotification.message
      ).catch(err => {
        console.error('Failed to send email notification:', err);
      });
    }
  };

  const createSseCallback = (currentUser: User) => (data: unknown) => {
    const p = data as { notificationTitle?: string; message?: string; issueTitle?: string; notificationSid?: string };
    if (p?.notificationTitle || p?.message) {
      addNotification({
        type: 'TICKET_CREATED',
        title: p.notificationTitle ?? '알림',
        message: p.message ?? '',
        issueId: p.notificationSid,
        issueTitle: p.issueTitle,
        userId: currentUser.id,
      });
      const toastMsg = p.message ?? p.notificationTitle ?? '알림';
      toast.info(toastMsg, { position: 'bottom-right' });
      invalidateOnStatusChange(queryClient);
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
      return updated;
    });
  };

  const markAllNotificationsAsRead = () => {
    setNotifications(prev => {
      const updated = prev.map(n => ({ ...n, read: true }));
      localStorage.setItem('notifications', JSON.stringify(updated));
      return updated;
    });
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
      // PUT /gateway/sis-api-op/user/{userSid}/update - 전체 payload 필요
      const roleMap: Record<User['role'], string> = { super_admin: '최고 관리자', admin: '관리자', user: '작업자', guest: '게스트' };
      await gatewayApi.updateUser(userSid, {
        userName: user.name,
        position: user.position ?? '',
        phoneNumber: user.phoneNumber ?? '',
        email,
        role: user.roleDisplay ?? roleMap[user.role] ?? '작업자',
      });
      const updatedUser = { ...user, linkedEmail: email };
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
    const userSid = user.userSid;
    if (userSid == null) {
      return { success: false, message: 'userSid가 없어 비밀번호 변경을 할 수 없습니다.' };
    }
    if (newPassword.length < 6) {
      return { success: false, message: '새 비밀번호는 6자 이상이어야 합니다.' };
    }
    try {
      await gatewayApi.updatePassword(userSid, { userPassword: newPassword });
      return { success: true };
    } catch (err) {
      console.error('[비밀번호 변경] API 호출 실패:', err);
      return {
        success: false,
        message: (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? '비밀번호 변경에 실패했습니다.',
      };
    }
  };

  // 이메일 전송 함수 (임시 구현)
  const sendEmailNotification = async (to: string, subject: string, body: string): Promise<void> => {
    // TODO: 백엔드 API 호출 - mailplug 연동
    // 현재는 콘솔에 출력 (개발용)
    console.log(`[임시 이메일 전송]`);
    console.log(`받는 사람: ${to}`);
    console.log(`제목: ${subject}`);
    console.log(`내용: ${body}`);
    console.log('---');
    
    // 실제로는 다음과 같은 API 호출이 필요:
    // await fetch('/api/notifications/email', {
    //   method: 'POST',
    //   headers: { 'Content-Type': 'application/json' },
    //   body: JSON.stringify({ to, subject, body })
    // });
    
    // 임시로 성공 시뮬레이션
    return Promise.resolve();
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
        updateIssueAssignee,
        reopenTicket,
        meetingAgendas,
        addMeetingAgenda,
        updateMeetingAgenda,
        internalizations,
        addInternalization,
        updateInternalization,
        closedTickets,
        notifications,
        addNotification,
        markNotificationAsRead,
        markAllNotificationsAsRead,
        updateUserLinkedEmail,
        updatePassword,
        sendEmailNotification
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
