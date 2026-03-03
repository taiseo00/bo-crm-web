import React, { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import type { User, Issue, MeetingAgenda, Internalization, ClosedTicket, Notification, NotificationType } from '../types';
import { Priority, IssueStatus, Rank } from '../types';
import { loginApi } from '../lib/authApi';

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

  // Closed Tickets (완료된 티켓 보관)
  closedTickets: ClosedTicket[];

  // Notifications
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, 'id' | 'createdAt' | 'read'>) => void;
  markNotificationAsRead: (notificationId: string) => void;
  markAllNotificationsAsRead: () => void;
  updateUserLinkedEmail: (userId: string, email: string) => void;
  updatePassword: (userId: string, currentPassword: string, newPassword: string) => Promise<{ success: boolean; message?: string }>;
  sendEmailNotification: (to: string, subject: string, body: string) => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// 더미 사용자 데이터
const dummyUsers: User[] = [
  {
    id: '1',
    username: 'super_admin',
    name: '총괄 관리자',
    email: 'super_admin@ksmartpia.co.kr',
    department: '시스템 관리팀',
    role: 'super_admin',
    rank: 'SAWON'
  },
  {
    id: '2',
    username: 'admin',
    name: '김대표',
    email: 'admin@ksmartpia.co.kr',
    department: '경영기획팀',
    role: 'admin',
    rank: 'DAEPIO'
  },
  {
    id: '3',
    username: 'isa',
    name: '박이사',
    email: 'isa@ksmartpia.co.kr',
    department: '상하수도팀',
    role: 'user',
    rank: 'ISA'
  },
  {
    id: '4',
    username: 'sangmu',
    name: '이상무',
    email: 'sangmu@ksmartpia.co.kr',
    department: '관리팀',
    role: 'user',
    rank: 'SANGMU'
  },
  {
    id: '5',
    username: 'bujang',
    name: '정부장',
    email: 'bujang@ksmartpia.co.kr',
    department: '상하수도팀',
    role: 'user',
    rank: 'BUJANG'
  },
  {
    id: '6',
    username: 'chajang',
    name: '최차장',
    email: 'chajang@ksmartpia.co.kr',
    department: '시설팀',
    role: 'user',
    rank: 'CHAJANG'
  },
  {
    id: '7',
    username: 'gwajang',
    name: '한과장',
    email: 'gwajang@ksmartpia.co.kr',
    department: '시스템팀',
    role: 'user',
    rank: 'GWAJANG'
  },
  {
    id: '8',
    username: 'daeri',
    name: '조대리',
    email: 'daeri@ksmartpia.co.kr',
    department: '상하수도팀',
    role: 'user',
    rank: 'DAERI'
  },
  {
    id: '9',
    username: 'juim',
    name: '권주임',
    email: 'juim@ksmartpia.co.kr',
    department: '시설팀',
    role: 'user',
    rank: 'JUIM'
  },
  {
    id: '10',
    username: 'sawon',
    name: '민사원',
    email: 'sawon@ksmartpia.co.kr',
    department: '상하수도팀',
    role: 'user',
    rank: 'SAWON'
  },
  {
    id: '11',
    username: 'sawon2',
    name: '강사원',
    email: 'sawon2@ksmartpia.co.kr',
    department: '시설팀',
    role: 'user',
    rank: 'SAWON'
  },
  {
    id: '12',
    username: 'sawon3',
    name: '윤사원',
    email: 'sawon3@ksmartpia.co.kr',
    department: '시스템팀',
    role: 'user',
    rank: 'SAWON'
  },
  {
    id: '13',
    username: 'gwajang2',
    name: '서과장',
    email: 'gwajang2@ksmartpia.co.kr',
    department: '관리팀',
    role: 'user',
    rank: 'GWAJANG'
  },
  {
    id: '14',
    username: 'chajang2',
    name: '송차장',
    email: 'chajang2@ksmartpia.co.kr',
    department: '상하수도팀',
    role: 'user',
    rank: 'CHAJANG'
  },
  {
    id: '15',
    username: 'bujang2',
    name: '임부장',
    email: 'bujang2@ksmartpia.co.kr',
    department: '시설팀',
    role: 'user',
    rank: 'BUJANG'
  },
  {
    id: '16',
    username: 'sangmu2',
    name: '오상무',
    email: 'sangmu2@ksmartpia.co.kr',
    department: '시스템팀',
    role: 'user',
    rank: 'SANGMU'
  }
];

// 더미 이슈 데이터
const dummyIssues: Issue[] = [
  {
    id: '1',
    title: '상수도관 누수 감지 시스템 개선',
    description: '현재 사용 중인 감지 시스템의 센서 민감도가 낮아 누수 조기 탐지가 어렵습니다. 고민감도 센서로 교체 필요.',
    status: IssueStatus.IN_PROGRESS,
    priority: Priority.HIGH,
    reporterId: '8',
    reporterName: '조대리',
    assigneeId: '8',
    assigneeName: '조대리',
    cc: [
      { id: '5', name: '정부장' },
      { id: '6', name: '최차장' }
    ],
    readLevel: 'DAERI',
    createdAt: new Date('2026-01-07'),
    updatedAt: new Date('2026-01-08'),
    category: '설비관리',
    attachments: [
      { id: 'att1', name: '누수감지시스템_현황보고서.pdf', size: 2048576, type: 'application/pdf' },
      { id: 'att2', name: '센서_사양서.xlsx', size: 512000, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
    ]
  },
  {
    id: '2',
    title: '주요 지역 수질 모니터링 보고서 자동화',
    description: '현재 수질 데이터를 엑셀로 매일 수동 입력하고 있습니다. 시스템과 연동하여 자동화가 필요합니다.',
    status: IssueStatus.MEETING,
    priority: Priority.MEDIUM,
    reporterId: '6',
    reporterName: '한과장',
    assigneeId: '6',
    assigneeName: '한과장',
    cc: [
      { id: '5', name: '정부장' },
      { id: '3', name: '박이사' }
    ],
    readLevel: 'GWAJANG',
    createdAt: new Date('2026-01-05'),
    updatedAt: new Date('2026-01-10'),
    meetingDate: new Date('2026-01-12'),
    category: '시스템개선',
    attachments: [
      { id: 'att3', name: '수질모니터링_데이터샘플.xlsx', size: 1024000, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
      { id: 'att4', name: '시스템연동_제안서.docx', size: 1536000, type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
    ]
  },
  {
    id: '3',
    title: '하수처리장 악취 제거 시설 추가',
    description: '인근 주민들의 민원이 증가하고 있습니다. 추가적인 악취 제거 시설 설치가 필요합니다.',
    status: IssueStatus.PENDING,
    priority: Priority.URGENT,
    reporterId: '9',
    reporterName: '권주임',
    assigneeId: '6',
    assigneeName: '최차장',
    cc: [
      { id: '6', name: '최차장' },
      { id: '5', name: '정부장' },
      { id: '4', name: '이상무' }
    ],
    readLevel: 'JUIM',
    createdAt: new Date('2026-01-12'),
    updatedAt: new Date('2026-01-12'),
    category: '시설확충'
  },
  {
    id: '4',
    title: '관로 노후화 데이터베이스 구축',
    description: '전국 배수관망의 노후도를 체계적으로 관리할 수 있는 DB 구축이 필요합니다.',
    status: IssueStatus.RESOLVED,
    priority: Priority.MEDIUM,
    reporterId: '6',
    reporterName: '한과장',
    assigneeId: '6',
    assigneeName: '한과장',
    cc: [
      { id: '3', name: '박이사' }
    ],
    readLevel: 'GWAJANG',
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-09'),
    resolvedDate: new Date('2026-01-09'),
    category: '데이터관리'
  },
  {
    id: '5',
    title: '펌프실 소음 저감 공사',
    description: '펌프실에서 발생하는 소음이 인근 주민에게 불편을 주고 있습니다. 방음 시설 설치가 필요합니다.',
    status: IssueStatus.IN_PROGRESS,
    priority: Priority.HIGH,
    reporterId: '11',
    reporterName: '강사원',
    assigneeId: '6',
    assigneeName: '최차장',
    cc: [
      { id: '15', name: '임부장' },
      { id: '9', name: '권주임' }
    ],
    readLevel: 'SAWON',
    createdAt: new Date('2026-01-10'),
    updatedAt: new Date('2026-01-11'),
    category: '시설확충',
    attachments: [
      { id: 'att5', name: '소음측정_보고서.pdf', size: 1536000, type: 'application/pdf' }
    ]
  },
  {
    id: '6',
    title: '모바일 앱 사용자 인증 시스템 개선',
    description: '현재 모바일 앱의 인증 방식이 불편하여 사용자 불만이 증가하고 있습니다. 생체인증 기능 추가 검토가 필요합니다.',
    status: IssueStatus.PENDING,
    priority: Priority.MEDIUM,
    reporterId: '11',
    reporterName: '윤사원',
    assigneeId: '6',
    assigneeName: '한과장',
    cc: [
      { id: '15', name: '오상무' },
      { id: '2', name: '박이사' }
    ],
    readLevel: 'SAWON',
    createdAt: new Date('2026-01-11'),
    updatedAt: new Date('2026-01-11'),
    category: '시스템개선'
  },
  {
    id: '7',
    title: '정수장 전력 사용량 모니터링 시스템 도입',
    description: '전력 사용량을 실시간으로 모니터링하여 비용 절감을 위한 시스템 도입이 필요합니다.',
    status: IssueStatus.IN_PROGRESS,
    priority: Priority.MEDIUM,
    reporterId: '12',
    reporterName: '서과장',
    assigneeId: '12',
    assigneeName: '서과장',
    cc: [
      { id: '3', name: '이상무' },
      { id: '1', name: '김대표' }
    ],
    readLevel: 'GWAJANG',
    createdAt: new Date('2026-01-08'),
    updatedAt: new Date('2026-01-12'),
    category: '시스템개선',
    attachments: [
      { id: 'att6', name: '전력모니터링_제안서.pdf', size: 2560000, type: 'application/pdf' },
      { id: 'att7', name: '비용분석.xlsx', size: 768000, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
    ]
  },
  {
    id: '8',
    title: '하수관 막힘 예방 정기 점검 체계 수립',
    description: '하수관 막힘 사고를 사전에 예방하기 위한 정기 점검 체계를 수립해야 합니다.',
    status: IssueStatus.PENDING,
    priority: Priority.LOW,
    reporterId: '9',
    reporterName: '민사원',
    assigneeId: '13',
    assigneeName: '송차장',
    cc: [
      { id: '4', name: '정부장' },
      { id: '7', name: '조대리' }
    ],
    readLevel: 'SAWON',
    createdAt: new Date('2026-01-13'),
    updatedAt: new Date('2026-01-13'),
    category: '설비관리'
  },
  {
    id: '9',
    title: '급수압 불균형 해소 방안',
    description: '일부 지역에서 급수압이 불안정하여 주민 불만이 있습니다. 압력 조절 밸브 교체 및 배관 개선이 필요합니다.',
    status: IssueStatus.IN_PROGRESS,
    priority: Priority.HIGH,
    reporterId: '13',
    reporterName: '송차장',
    assigneeId: '13',
    assigneeName: '송차장',
    cc: [
      { id: '4', name: '정부장' },
      { id: '2', name: '박이사' },
      { id: '9', name: '민사원' }
    ],
    readLevel: 'CHAJANG',
    createdAt: new Date('2026-01-06'),
    updatedAt: new Date('2026-01-12'),
    category: '설비관리',
    attachments: [
      { id: 'att8', name: '급수압_측정데이터.xlsx', size: 512000, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
    ]
  },
  {
    id: '10',
    title: '재해 대응 매뉴얼 개정',
    description: '기존 재해 대응 매뉴얼이 최신 상황을 반영하지 못하고 있습니다. 개정 작업이 필요합니다.',
    status: IssueStatus.RESOLVED,
    priority: Priority.MEDIUM,
    reporterId: '3',
    reporterName: '이상무',
    assigneeId: '3',
    assigneeName: '이상무',
    cc: [
      { id: '1', name: '김대표' },
      { id: '12', name: '서과장' }
    ],
    readLevel: 'SANGMU',
    createdAt: new Date('2025-12-28'),
    updatedAt: new Date('2026-01-05'),
    resolvedDate: new Date('2026-01-05'),
    category: '기타'
  },
  {
    id: '11',
    title: '수질 검사 자동화 장비 도입',
    description: '수질 검사를 자동화하여 검사 시간을 단축하고 정확도를 높이기 위한 장비 도입이 필요합니다.',
    status: IssueStatus.MEETING,
    priority: Priority.MEDIUM,
    reporterId: '2',
    reporterName: '박이사',
    assigneeId: '2',
    assigneeName: '박이사',
    cc: [
      { id: '1', name: '김대표' },
      { id: '6', name: '한과장' },
      { id: '11', name: '윤사원' }
    ],
    readLevel: 'ISA',
    createdAt: new Date('2026-01-09'),
    updatedAt: new Date('2026-01-11'),
    meetingDate: new Date('2026-01-15'),
    category: '시설확충',
    attachments: [
      { id: 'att9', name: '장비_사양서.pdf', size: 3072000, type: 'application/pdf' },
      { id: 'att10', name: '비용견적서.xlsx', size: 1024000, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
    ]
  },
  {
    id: '12',
    title: '시민 신고 앱 기능 개선',
    description: '시민들이 사용하는 신고 앱의 UI/UX 개선 및 신고 처리 현황 조회 기능 추가가 필요합니다.',
    status: IssueStatus.PENDING,
    priority: Priority.MEDIUM,
    reporterId: '15',
    reporterName: '오상무',
    assigneeId: '11',
    assigneeName: '윤사원',
    cc: [
      { id: '6', name: '한과장' },
      { id: '1', name: '김대표' }
    ],
    readLevel: 'SANGMU',
    createdAt: new Date('2026-01-14'),
    updatedAt: new Date('2026-01-14'),
    category: '시스템개선'
  },
  {
    id: '13',
    title: '정수장 필터 교체 주기 최적화',
    description: '현재 필터 교체 주기가 비효율적입니다. 사용량과 수질 데이터를 분석하여 최적의 교체 주기를 수립해야 합니다.',
    status: IssueStatus.IN_PROGRESS,
    priority: Priority.LOW,
    reporterId: '14',
    reporterName: '임부장',
    assigneeId: '14',
    assigneeName: '임부장',
    cc: [
      { id: '5', name: '최차장' },
      { id: '10', name: '강사원' }
    ],
    readLevel: 'BUJANG',
    createdAt: new Date('2026-01-04'),
    updatedAt: new Date('2026-01-11'),
    category: '설비관리',
    attachments: [
      { id: 'att11', name: '필터_사용량_분석.xlsx', size: 640000, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
    ]
  },
  {
    id: '14',
    title: '직원 안전 교육 프로그램 개편',
    description: '현장 작업 직원들의 안전 의식을 높이기 위한 교육 프로그램을 개편해야 합니다.',
    status: IssueStatus.RESOLVED,
    priority: Priority.MEDIUM,
    reporterId: '1',
    reporterName: '김대표',
    assigneeId: '3',
    assigneeName: '이상무',
    cc: [
      { id: '12', name: '서과장' },
      { id: '14', name: '임부장' }
    ],
    readLevel: 'DAEPIO',
    createdAt: new Date('2025-12-30'),
    updatedAt: new Date('2026-01-08'),
    resolvedDate: new Date('2026-01-08'),
    category: '기타'
  },
  {
    id: '15',
    title: '데이터 백업 시스템 이중화',
    description: '현재 단일 백업 시스템으로는 위험합니다. 이중화를 통한 데이터 보안 강화가 필요합니다.',
    status: IssueStatus.PENDING,
    priority: Priority.HIGH,
    reporterId: '6',
    reporterName: '한과장',
    assigneeId: '6',
    assigneeName: '한과장',
    cc: [
      { id: '15', name: '오상무' },
      { id: '1', name: '김대표' },
      { id: '11', name: '윤사원' }
    ],
    readLevel: 'GWAJANG',
    createdAt: new Date('2026-01-15'),
    updatedAt: new Date('2026-01-15'),
    category: '시스템개선'
  }
];

// 더미 회의 안건 데이터
const dummyMeetingAgendas: MeetingAgenda[] = [
  {
    id: '1',
    issueId: '2',
    issueTitle: '주요 지역 수질 모니터링 보고서 자동화',
    status: 'pending',
    meetingDate: new Date('2026-01-12')
  },
  {
    id: '2',
    issueId: '11',
    issueTitle: '수질 검사 자동화 장비 도입',
    status: 'pending',
    meetingDate: new Date('2026-01-15')
  }
];

// 더미 내재화 데이터
const dummyInternalizations: Internalization[] = [
  {
    id: '1',
    issueId: '4',
    issueTitle: '관로 노후화 데이터베이스 구축',
    reviewDate: new Date('2026-01-10'),
    reviewerId: '1',
    reviewerName: '김대표',
    status: 'approved',
    reason: '전국적으로 확대 적용 가능한 우수 사례'
  },
  {
    id: '2',
    issueId: '10',
    issueTitle: '재해 대응 매뉴얼 개정',
    reviewDate: new Date('2026-01-06'),
    reviewerId: '1',
    reviewerName: '김대표',
    status: 'approved',
    reason: '실무에 바로 적용 가능한 개선 사항'
  },
  {
    id: '3',
    issueId: '14',
    issueTitle: '직원 안전 교육 프로그램 개편',
    reviewDate: new Date('2026-01-09'),
    reviewerId: '2',
    reviewerName: '박이사',
    status: 'approved',
    reason: '다른 부서에도 참고할 만한 우수 사례'
  }
];

interface AppProviderProps {
  children: ReactNode;
}

export const AppProvider: React.FC<AppProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [issues, setIssues] = useState<Issue[]>(dummyIssues);
  const [meetingAgendas, setMeetingAgendas] = useState<MeetingAgenda[]>(dummyMeetingAgendas);
  const [internalizations, setInternalizations] = useState<Internalization[]>(dummyInternalizations);
  const [closedTickets, setClosedTickets] = useState<ClosedTicket[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  // 세션 복구
  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (savedUser) {
      const parsedUser = JSON.parse(savedUser);
      setUser(parsedUser);
    }
    
    // 알림 복구
    const savedNotifications = localStorage.getItem('notifications');
    if (savedNotifications) {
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
      const user = res.user;
      const token = res.token ?? res.accessToken;

      setUser(user);
      localStorage.setItem('user', JSON.stringify(user));
      if (token) {
        localStorage.setItem('token', token);
      }
      // 데모용: 비밀번호 변경 시 현재 비밀번호 검증을 위해 저장 (실서비스에서는 제거)
      if (password) {
        localStorage.setItem(`itm_password_${user.id}`, password);
      }
      return true;
    } catch {
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('user');
    localStorage.removeItem('token');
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

    // 알림 전송: 티켓 참조자들에게 티켓 생성 알림
    const notifyUsers = (issueData.cc || []).map(cc => cc.id);
    notifyUsers.forEach(userId => {
      addNotification({
        type: 'TICKET_CREATED',
        title: '새로운 티켓이 생성되었습니다',
        message: `${issueData.reporterName}님이 "${newIssue.title}" 티켓을 생성했습니다.`,
        issueId: newIssue.id,
        issueTitle: newIssue.title,
        userId
      });
    });
  };

  // 티켓 종료 상태인지 확인
  const isClosedStatus = (status: IssueStatus): boolean => {
    return status === IssueStatus.RESOLVED;
  };

  // 티켓을 보관소에 추가하는 함수
  const archiveTicket = (issue: Issue, finalStatus: IssueStatus, closedReason?: string, source: 'issue' | 'meeting' = 'issue', meetingAgendaId?: string) => {
    setClosedTickets(prev => {
      // 이미 보관된 티켓인지 확인 (중복 방지)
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
    const statusText = {
      [IssueStatus.PENDING]: '이슈 제기',
      [IssueStatus.IN_PROGRESS]: '처리 중',
      [IssueStatus.MEETING]: '회의 예정',
      [IssueStatus.RESOLVED]: '완료됨',
    }[status] || status;

    const notifyUsers = [
      currentIssue.reporterId, // 생성자
      ...(currentIssue.cc || []).map(cc => cc.id) // 참조자들
    ].filter((id, index, self) => self.indexOf(id) === index); // 중복 제거

    notifyUsers.forEach(userId => {
      addNotification({
        type: 'STATUS_CHANGED',
        title: '티켓 상태가 변경되었습니다',
        message: `"${currentIssue.title}" 티켓의 상태가 "${statusText}"로 변경되었습니다.`,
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

        // 종료 상태로 변경된 경우 티켓 보관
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

  // 티켓 재오픈 함수
  const reopenTicket = (closedTicketId: string) => {
    // closedTickets에서 티켓 찾기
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
        title: '티켓이 재오픈되었습니다',
        message: `"${closedTicket.issueTitle}" 티켓이 재오픈되었습니다.`,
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
          // 회의 안건에서 완료된 경우 티켓 보관 (중복 방지를 위해 직접 보관)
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
    const targetUser = dummyUsers.find(u => u.id === notificationData.userId);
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

  const updateUserLinkedEmail = (userId: string, email: string) => {
    // 사용자 목록 업데이트
    const updatedUsers = dummyUsers.map(u => 
      u.id === userId ? { ...u, linkedEmail: email } : u
    );
    
    // 현재 사용자도 업데이트
    if (user && user.id === userId) {
      const updatedUser = { ...user, linkedEmail: email };
      setUser(updatedUser);
      localStorage.setItem('user', JSON.stringify(updatedUser));
    }
    
    // TODO: 백엔드 API 호출로 실제 사용자 데이터 업데이트
    console.log(`[임시] 사용자 ${userId}의 이메일이 ${email}로 연동되었습니다.`);
  };

  const updatePassword = async (
    userId: string,
    currentPassword: string,
    newPassword: string
  ): Promise<{ success: boolean; message?: string }> => {
    // TODO: 백엔드 API 호출 (PATCH /api/users/{userId}/password)
    // 데모: localStorage에 저장된 비밀번호와 비교
    const storedPassword = localStorage.getItem(`itm_password_${userId}`);
    if (storedPassword !== null && storedPassword !== currentPassword) {
      return { success: false, message: '현재 비밀번호가 일치하지 않습니다.' };
    }
    if (newPassword.length < 6) {
      return { success: false, message: '새 비밀번호는 6자 이상이어야 합니다.' };
    }
    localStorage.setItem(`itm_password_${userId}`, newPassword);
    return { success: true };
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
        users: dummyUsers,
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
