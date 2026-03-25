import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { useApp } from '../context/AppContext';
import { completeApi, issuesApi, filesApi, parseArray, parseObject } from '../api';
import { invalidateOnStatusChange } from '../query/invalidateDashboard';
import { useUserNames } from '../hooks/useUserNames';
import EditIssueModal from './EditIssueModal';
import { IssueStatus, Priority, Rank, statusCodeToStatus, getIssueStatusLabel } from '../types';
import {
  User,
  Calendar as CalendarIcon,
  CheckCircle2,
  Edit,
  Send,
  Trash2,
  Link as LinkIcon,
  Paperclip,
  File,
  Download,
  RotateCcw,
  RotateCw,
  Ticket,
  ArrowBigRightDash,
  AlertCircle
} from 'lucide-react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import IssueComments from './IssueComments';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  VisuallyHidden,
} from './ui/dialog';
import { motion, AnimatePresence } from 'framer-motion';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Keyboard, Mousewheel } from 'swiper/modules';
import DescriptionRenderer from './DescriptionRenderer';
import type { AxiosError } from 'axios';

function getAxiosResponseStatus(err: unknown): number | undefined {
  const ax = err as AxiosError | undefined;
  return ax?.response?.status;
}

interface IssueDetailModalProps {
  issueId: string | null;
  isOpen: boolean;
  onClose: () => void;
}

const IssueDetailModal: React.FC<IssueDetailModalProps> = ({ issueId, isOpen, onClose }) => {
  const queryClient = useQueryClient();
  const { issues, updateIssueStatus, deleteIssue, updateIssue, reopenTicket, user, addMeetingAgenda, meetingAgendas, closedTickets } = useApp();

  // 모달 스택 관리 (이전 이슈 ID들의 히스토리)
  const [modalStack, setModalStack] = useState<string[]>([]);
  const [currentIssueId, setCurrentIssueId] = useState<string | null>(issueId);
  // 설명 본문 이미지 클릭 시 원본 크기 미리보기
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  // issueId가 변경되면 currentIssueId 업데이트
  useEffect(() => {
    if (issueId) {
      setCurrentIssueId(issueId);
      setModalStack([]); // 새로운 모달이 열릴 때 스택 초기화
    }
  }, [issueId]);

  // 모달 닫힐 때 이미지 미리보기도 닫기
  useEffect(() => {
    if (!isOpen) setImagePreviewUrl(null);
  }, [isOpen]);

  // 이미지 미리보기 열렸을 때 ESC / 오버레이 클릭으로 닫기
  // — 캡처 단계 네이티브 리스너: Radix Dialog보다 먼저 실행되어 이벤트 가로채기
  useEffect(() => {
    if (!imagePreviewUrl) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setImagePreviewUrl(null);
      }
    };

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // 이미지 자체 클릭은 무시, 그 외(오버레이 배경·X 버튼) 클릭 시 닫기
      if (!target.closest('[data-image-preview-img]')) {
        e.stopPropagation();
        setImagePreviewUrl(null);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('click', onClick, true);
    };
  }, [imagePreviewUrl]);

  // API: 카테고리 조회 (code → name 매핑용)
  const { data: categoriesData } = useQuery({
    queryKey: ['issues', 'categories'],
    queryFn: async () => {
      const res = await issuesApi.getCategories();
      return parseArray<{ code: number; name: string }>(res?.data ?? []);
    },
    enabled: isOpen,
  });
  const categoryNameMap = useMemo(() => {
    const map = new Map<number, string>();
    (categoriesData ?? []).forEach((c) => map.set(c.code, c.name));
    return map;
  }, [categoriesData]);

  // API: 이슈 상세 조회 GET /api/issues/{id}
  const { data: apiDetailRaw, isLoading: isDetailLoading, isFetched: isDetailFetched, isError: isDetailError, error: detailQueryError } = useQuery({
    queryKey: ['issue', 'detail', currentIssueId],
    queryFn: async () => {
      if (!currentIssueId) return null;
      const res = await issuesApi.getDetail(currentIssueId);
      // res.data가 undefined일 수 있음 - 다양한 응답 구조 대응
      const responseData = res?.data ?? res;
      const raw = parseObject<{
        issueSid: number;
        title: string;
        description?: string;
        statusCode: number | string;
        category?: number;
        priority?: number;
        userId?: string;
        referenceIds?: string[];
        createdAt: string;
        updatedAt?: string;
        comments?: Array<{
          commnetSid?: number;
          commentSid?: number;
          content?: string;
          userId?: string;
          commentDate?: string;
          files?: Array<{ fileSid?: number; originName?: string; fileUrl?: string }>;
        }>;
      }>(responseData) ?? (typeof responseData === 'object' && responseData !== null ? responseData : null);
      return raw && (raw.issueSid != null || raw.title) ? raw : null;
    },
    enabled: !!currentIssueId && isOpen,
    retry: false, // 404 등 에러 시 재시도 없이 즉시 실패 처리
  });

  const detailUserIds = useMemo(() => {
    if (!apiDetailRaw) return [];
    const ids = new Set<string>();
    apiDetailRaw.userId && ids.add(apiDetailRaw.userId);
    apiDetailRaw.referenceIds?.forEach((id: string) => id && ids.add(id));
    (apiDetailRaw.comments ?? []).forEach((c: { userId?: string }) => c.userId && ids.add(c.userId));
    return Array.from(ids);
  }, [apiDetailRaw]);

  const { getUserName } = useUserNames(detailUserIds);

  // API 댓글 형식: { commnetSid, content, userId, commentDate } → Opinion (commnetSid 오타 대응)
  const apiComments = useMemo(() => {
    const arr = apiDetailRaw?.comments ?? [];
    if (import.meta.env.DEV && arr.length > 0) {
      console.log('[댓글 리스트] API raw:', arr);
    }
    return arr.map((c: { commnetSid?: number; commentSid?: number; content?: string; userId?: string; commentDate?: string; files?: Array<{ fileSid?: number; originName?: string; fileUrl?: string }> }, i: number) => {
      const sid = (c as { commnetSid?: number }).commnetSid ?? (c as { commentSid?: number }).commentSid;
      const files = (c.files ?? []) as Array<{ fileSid?: number; originName?: string; fileUrl?: string }>;
      const attachments = files.map((f, fi) => ({
        id: String(f.fileSid ?? `file-${i}-${fi}`),
        name: f.originName ?? '파일',
        size: 0,
        type: '',
        url: f.fileUrl,
      }));
      return {
        id: sid != null ? String(sid) : `comment-${i}`,
        text: c.content ?? '',
        authorId: c.userId ?? '',
        authorName: (getUserName(c.userId ?? '') || c.userId) ?? '-',
        createdAt: c.commentDate ? new Date(c.commentDate) : new Date(),
        attachments: attachments.length > 0 ? attachments : undefined,
      };
    });
  }, [apiDetailRaw?.comments, getUserName]);

  /** API 응답의 연관 이슈를 { id, title, description }[] 형식으로 정규화
   * API: [{ issueSid, title, description }] | 기존: string[] (ID 목록) */
  const normalizeRelatedIssues = (raw: unknown): Array<{ id: string; title: string; description?: string }> => {
    if (!Array.isArray(raw) || raw.length === 0) return [];
    const result: Array<{ id: string; title: string; description?: string }> = [];
    for (const item of raw) {
      if (item != null && typeof item === 'object' && 'issueSid' in item) {
        const o = item as { issueSid: number; title?: string; description?: string };
        const id = String(o.issueSid);
        if (id) result.push({ id, title: String(o.title ?? ''), description: o.description });
      } else if (typeof item === 'string' && item) {
        result.push({ id: item, title: item });
      }
    }
    return result;
  };

  /** API 응답의 첨부파일을 { id, name, url? } 형식으로 정규화 (files: fileSid, originName, fileUrl) */
  const normalizeAttachments = (raw: Record<string, unknown>): Array<{ id: string; name: string; url?: string }> => {
    const arr = (raw.attachments ?? raw.files ?? raw.fileList ?? []) as unknown[];
    if (!Array.isArray(arr) || arr.length === 0) return [];
    return arr
      .filter((item): item is Record<string, unknown> => item != null && typeof item === 'object')
      .map((item, i) => ({
        id: String(item.id ?? item.fileSid ?? item.sid ?? item.fileId ?? `file-${i}`),
        name: String(item.originName ?? item.name ?? item.fileName ?? item.originalFilename ?? item.filename ?? '파일'),
        url: typeof item.fileUrl === 'string' ? item.fileUrl : typeof item.url === 'string' ? item.url : typeof item.path === 'string' ? item.path : undefined,
      }));
  };

  const apiDetail = useMemo(() => {
    if (!apiDetailRaw) return null;
    const raw = apiDetailRaw as Record<string, unknown>;
    return {
      id: String(apiDetailRaw.issueSid),
      title: apiDetailRaw.title,
      description: apiDetailRaw.description ?? '',
      status: statusCodeToStatus(apiDetailRaw.statusCode),
      priority: (apiDetailRaw.priority === 3 ? 'URGENT' : apiDetailRaw.priority === 2 ? 'HIGH' : apiDetailRaw.priority === 1 ? 'MEDIUM' : 'LOW') as Priority,
      reporterId: apiDetailRaw.userId,
      reporterName: getUserName(apiDetailRaw.userId) || apiDetailRaw.userId,
      assigneeId: raw.assigneeId as string | undefined,
      assigneeName: raw.assigneeName as string | undefined,
      cc: (apiDetailRaw.referenceIds ?? []).map((id: string) => ({ id, name: getUserName(id) || id })),
      readLevel: 'SAWON' as Rank,
      createdAt: new Date(apiDetailRaw.createdAt),
      updatedAt: new Date(apiDetailRaw.updatedAt ?? apiDetailRaw.createdAt),
      category: String(apiDetailRaw.category ?? ''),
      relatedIssues: normalizeRelatedIssues(raw.relatedIssues),
      attachments: normalizeAttachments(raw),
      reopened: (raw.reopened as boolean | undefined) ?? false,
      resolvedDate: raw.resolvedDate ? new Date(raw.resolvedDate as string) : undefined,
    };
  }, [apiDetailRaw, getUserName]);

  const contextIssue = currentIssueId ? issues.find((i: { id: string }) => i.id === currentIssueId) : null;
  const issue = apiDetail ?? contextIssue ?? null;
  
  // 회의 안건 첨언 찾기
  const meetingAgenda = issue ? meetingAgendas.find(a => a.issueId === issue.id) : null;
  const agendaNote = meetingAgenda?.notes;
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmStep, setDeleteConfirmStep] = useState<1 | 2>(1);
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [meetingNote, setMeetingNote] = useState('');
  const [isMeetingSubmitting, setIsMeetingSubmitting] = useState(false);
  const [showAgendaNoteModal, setShowAgendaNoteModal] = useState(false);
  const [showStartProcessingModal, setShowStartProcessingModal] = useState(false);
  const [showRevertToPendingModal, setShowRevertToPendingModal] = useState(false);
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [showCompleteConfirmModal, setShowCompleteConfirmModal] = useState(false);
  const [showAsCompleteConfirmModal, setShowAsCompleteConfirmModal] = useState(false);
  const [showCancelMeetingModal, setShowCancelMeetingModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [relatedIssuesSlideIndex, setRelatedIssuesSlideIndex] = useState(0);
  const [showCompletionAnimation, setShowCompletionAnimation] = useState(false);
  const [showDeleteSuccessAnimation, setShowDeleteSuccessAnimation] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isMessageClosing, setIsMessageClosing] = useState(false);
  const [isDeleteMessageClosing, setIsDeleteMessageClosing] = useState(false);
  const [previousStatus, setPreviousStatus] = useState<IssueStatus | null>(null);
  
  // 상태 변경 추적 - 이전 상태를 저장하여 애니메이션 방향 결정
  useEffect(() => {
    if (issue) {
      // 초기 로드 시에만 현재 상태로 설정
      if (previousStatus === null) {
        setPreviousStatus(issue.status);
      } else if (previousStatus !== issue.status) {
        // 상태가 변경되었을 때는 이전 상태를 유지 (애니메이션 방향 결정용)
        // 애니메이션 완료 후 이전 상태 업데이트
        const timer = setTimeout(() => {
          setPreviousStatus(issue.status);
        }, 500); // 애니메이션 완료 후 업데이트
        return () => clearTimeout(timer);
      }
    }
  }, [issue?.status, previousStatus]);
  
  // 모달이 닫힐 때 상태 초기화
  useEffect(() => {
    if (!isOpen) {
      setShowDeleteModal(false);
      setShowMeetingModal(false);
      setMeetingNote('');
      setIsMeetingSubmitting(false);
      setShowStartProcessingModal(false);
      setShowRevertToPendingModal(false);
      setShowReopenModal(false);
      setShowCompleteConfirmModal(false);
      setShowAsCompleteConfirmModal(false);
      setShowEditModal(false);
      setShowCompletionAnimation(false);
      setShowDeleteSuccessAnimation(false);
      setIsClosing(false);
      setIsMessageClosing(false);
      setIsDeleteMessageClosing(false);
      setModalStack([]);
      setCurrentIssueId(null);
      setPreviousStatus(null);
    }
  }, [isOpen]);

  // 모달 닫기 핸들러 (스택이 있으면 이전 이슈로 돌아가고, 없으면 완전히 닫기)
  const handleClose = () => {
    if (modalStack.length > 0) {
      // 스택에서 마지막 이슈를 가져와서 현재 이슈로 설정
      const previousIssueId = modalStack[modalStack.length - 1];
      setModalStack(prev => prev.slice(0, -1));
      setCurrentIssueId(previousIssueId);
    } else {
      // 스택이 비어있으면 완전히 닫기
      onClose();
    }
  };

  const handleDelete = async () => {
    if (!issue) return;
    try {
      await issuesApi.delete(issue.id);
      deleteIssue(issue.id);
      invalidateOnStatusChange(queryClient, issue.id);
      setDeleteConfirmStep(1);
      setShowDeleteModal(false);
      setShowDeleteSuccessAnimation(true);
      // "삭제되었습니다!" 메시지 표시 후 모달 닫힘 애니메이션 (완료와 동일한 타이밍)
      setTimeout(() => {
        setIsClosing(true);
        setTimeout(() => {
          onClose();
          setIsClosing(false);
          setTimeout(() => {
            setIsDeleteMessageClosing(true);
            setTimeout(() => {
              setShowDeleteSuccessAnimation(false);
              setIsDeleteMessageClosing(false);
            }, 300);
          }, 50);
        }, 300);
      }, 1500);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: unknown } };
      console.error('삭제 실패:', err);
      const msg = axiosErr.response?.data && typeof axiosErr.response.data === 'object' && 'message' in axiosErr.response.data
        ? String((axiosErr.response.data as { message?: string }).message)
        : '삭제에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
    }
  };

  // 참조자가 처리 시작 (확인 모달 표시)
  const handleStartProcessingClick = () => {
    if (issue && issue.status === IssueStatus.PENDING) {
      setShowStartProcessingModal(true);
    }
  };

  // 처리 시작 확인 - API transition 호출로 다음 단계 진행
  const handleStartProcessingConfirm = async () => {
    if (!issue) return;
    try {
      // statusCode 10 = PROCESSING (처리중)
      await issuesApi.transition(issue.id, 10);
      setShowStartProcessingModal(false);
      updateIssueStatus(issue.id, IssueStatus.IN_PROGRESS);
      invalidateOnStatusChange(queryClient, issue.id);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: unknown } };
      console.error('처리 시작 실패:', err);
      const msg = axiosErr.response?.data && typeof axiosErr.response.data === 'object' && 'message' in axiosErr.response.data
        ? String((axiosErr.response.data as { message?: string }).message)
        : axiosErr.response?.status === 500
          ? '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.'
          : '처리 시작에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
    }
  };

  // 처리중 상태를 대기 상태로 되돌리기 (확인 모달 표시)
  const handleRevertToPendingClick = () => {
    if (issue && issue.status === IssueStatus.IN_PROGRESS) {
      setShowRevertToPendingModal(true);
    }
  };

  // 대기 상태로 되돌리기 확인 (API rollback 호출 후 화면 갱신)
  const handleRevertToPendingConfirm = async () => {
    if (!issue) return;
    try {
      await issuesApi.rollback(issue.id);
      updateIssueStatus(issue.id, IssueStatus.PENDING);
      invalidateOnStatusChange(queryClient, issue.id);
      setShowRevertToPendingModal(false);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: unknown } };
      console.error('되돌리기 실패:', err);
      const msg = axiosErr.response?.data && typeof axiosErr.response.data === 'object' && 'message' in axiosErr.response.data
        ? String((axiosErr.response.data as { message?: string }).message)
        : '되돌리기에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
    }
  };

  // 현재 사용자가 참조자인지 확인 (super_admin은 항상 true)
  // API referenceIds는 userId 또는 userSid일 수 있으므로 둘 다 비교
  const isUserInCC = (): boolean => {
    if (!issue || !user) return false;
    if (user.role === 'super_admin') return true;
    return issue.cc?.some((cc: { id: string }) => cc.id === user.id || cc.id === user.username) || false;
  };

  // 생성자 여부 (API는 userId, 로그인 user.id는 userSid일 수 있음)
  const isReporter = (): boolean => {
    if (!user || !issue) return false;
    return user.id === issue.reporterId || user.username === issue.reporterId;
  };

  const handleCompleteClick = () => {
    if (issue?.status === IssueStatus.IN_PROGRESS) {
      setShowCompleteConfirmModal(true);
    }
  };

  const handleCompleteConfirm = async () => {
    if (!issue || issue.status !== IssueStatus.IN_PROGRESS) return;

    setShowCompleteConfirmModal(false);
    setShowCompletionAnimation(true);

    try {
      await issuesApi.complete(issue.id);
      updateIssueStatus(issue.id, IssueStatus.RESOLVED);
      invalidateOnStatusChange(queryClient, issue.id);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: unknown } };
      console.error('완료 처리 실패:', err);
      const msg = axiosErr.response?.data && typeof axiosErr.response.data === 'object' && 'message' in axiosErr.response.data
        ? String((axiosErr.response.data as { message?: string }).message)
        : axiosErr.response?.status === 500
          ? '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.'
          : '완료 처리에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
      setShowCompletionAnimation(false);
      setShowCompleteConfirmModal(true);
      return;
    }
    
    // 모달 페이드아웃 시작
    setTimeout(() => {
      // 모달 페이드아웃 시작
      setIsClosing(true);
      
      // 모달 페이드아웃이 완전히 끝나는 순간에 모달 닫기
      setTimeout(() => {
        onClose(); // 모달 닫기
        setIsClosing(false);
        
        // 모달이 닫힌 후 메시지 페이드아웃 시작
        setTimeout(() => {
          setIsMessageClosing(true);
          
          // 메시지 페이드아웃이 끝나면 애니메이션 완전히 종료
          setTimeout(() => {
            setShowCompletionAnimation(false);
            setIsMessageClosing(false);
          }, 300); // 메시지 페이드아웃 시간 (0.3초, 더 빠르게)
        }, 50); // 모달 닫힌 후 약간의 딜레이 (더 빠르게)
      }, 300); // 모달 페이드아웃 시간 (0.3초, 더 빠르게)
    }, 1500); // "완료되었습니다!" 메시지 표시 시간 (더 빠르게)
  };

  const handleAsCompleteClick = () => {
    if (!issue || issue.status !== IssueStatus.AS_REQUEST) return;
    setShowAsCompleteConfirmModal(true);
  };

  const handleAsCompleteConfirm = async () => {
    if (!issue || issue.status !== IssueStatus.AS_REQUEST) return;
    setShowAsCompleteConfirmModal(false);
    try {
      await issuesApi.completeAs(issue.id);
      updateIssueStatus(issue.id, IssueStatus.AS_COMPLETE);
      invalidateOnStatusChange(queryClient, issue.id);
      toast.success('AS가 완료 처리되었습니다.');
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: unknown } };
      console.error('AS 완료 실패:', err);
      const msg =
        axiosErr.response?.data &&
        typeof axiosErr.response.data === 'object' &&
        'message' in axiosErr.response.data
          ? String((axiosErr.response.data as { message?: string }).message)
          : 'AS 완료 처리에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
    }
  };

  // 주간 회의 안건으로 이동 (첨언 입력 모달 표시)
  const handleMoveToMeeting = () => {
    if (issue) {
      setShowMeetingModal(true);
    }
  };

  // 회의 안건 등록 확인 (API 연동)
  const handleMeetingConfirm = async () => {
    if (!issue || isMeetingSubmitting) return;
    setIsMeetingSubmitting(true);
    try {
      await issuesApi.setMeeting(issue.id, { advice: meetingNote.trim() || '' });
      addMeetingAgenda({
        issueId: issue.id,
        issueTitle: issue.title,
        status: 'pending',
        meetingDate: new Date(),
        notes: meetingNote.trim() || undefined
      });
      updateIssueStatus(issue.id, IssueStatus.MEETING);
      invalidateOnStatusChange(queryClient, issue.id);
      setShowMeetingModal(false);
      setMeetingNote('');
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: unknown } };
      const msg = axiosErr.response?.data && typeof axiosErr.response.data === 'object' && 'message' in axiosErr.response.data
        ? String((axiosErr.response.data as { message?: string }).message)
        : '회의 안건 등록에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
    } finally {
      setIsMeetingSubmitting(false);
    }
  };

  // 이슈 재오픈 확인 모달 표시
  const handleReopenTicketClick = () => {
    setShowReopenModal(true);
  };

  // 이슈 재오픈 핸들러 (API reopen 호출 후 화면 갱신)
  const handleReopenTicket = async () => {
    if (!issue) return;
    setShowReopenModal(false);
    try {
      await completeApi.reopen(issue.id);
      const closedTicket = closedTickets.find(t => t.issueId === issue.id);
      if (closedTicket) {
        reopenTicket(closedTicket.id);
      } else {
        updateIssue(issue.id, { reopened: true, createdAt: new Date() });
        updateIssueStatus(issue.id, IssueStatus.PENDING);
      }
      invalidateOnStatusChange(queryClient, issue.id);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: unknown } };
      console.error('재오픈 실패:', err);
      const msg = axiosErr.response?.data && typeof axiosErr.response.data === 'object' && 'message' in axiosErr.response.data
        ? String((axiosErr.response.data as { message?: string }).message)
        : '재오픈에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
    }
  };

  // 안건 등록 취소 (회의 예정 → 처리중, rollback API 사용)
  const handleCancelMeetingClick = () => {
    if (issue && issue.status === IssueStatus.MEETING) {
      setShowCancelMeetingModal(true);
    }
  };

  const handleCancelMeetingConfirm = async () => {
    if (!issue) return;
    try {
      await issuesApi.rollback(issue.id);
      updateIssueStatus(issue.id, IssueStatus.IN_PROGRESS);
      invalidateOnStatusChange(queryClient, issue.id);
      setShowCancelMeetingModal(false);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: unknown } };
      const msg = axiosErr.response?.data && typeof axiosErr.response.data === 'object' && 'message' in axiosErr.response.data
        ? String((axiosErr.response.data as { message?: string }).message)
        : '안건 등록 취소에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
    }
  };

  // 회의 안건 등록 권한 체크 (super_admin, 담당자, 생성자, 대표)
  // API는 userId 사용, 로그인 user.id는 userSid일 수 있으므로 둘 다 비교
  const canMoveToMeeting = () => {
    if (!user || !issue) return false;
    if (user.role === 'super_admin') return true;
    if (user.rank === Rank.DAEPIO) return true;
    if (user.id === issue.reporterId || user.username === issue.reporterId) return true;
    if (issue.assigneeId && (user.id === issue.assigneeId || user.username === issue.assigneeId)) return true;
    return false;
  };

  const getStatusColor = (status: IssueStatus) => {
    switch (status) {
      case IssueStatus.PENDING:
        return 'bg-gray-100 text-gray-800 border-gray-300';
      case IssueStatus.IN_PROGRESS:
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case IssueStatus.MEETING:
        return 'bg-purple-100 text-purple-800 border-purple-300';
      case IssueStatus.RESOLVED:
        return 'bg-green-100 text-green-800 border-green-300';
      case IssueStatus.AS_REQUEST:
        return 'bg-amber-100 text-amber-900 border-amber-300';
      case IssueStatus.AS_COMPLETE:
        return 'bg-teal-100 text-teal-900 border-teal-300';
      case IssueStatus.REOPENED:
        return 'bg-orange-100 text-orange-800 border-orange-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const getStatusText = (status: IssueStatus | string | number) => getIssueStatusLabel(status);

  const getPriorityColor = (priority: Priority) => {
    switch (priority) {
      case Priority.URGENT:
        return 'bg-red-500';
      case Priority.HIGH:
        return 'bg-orange-500';
      case Priority.MEDIUM:
        return 'bg-yellow-500';
      case Priority.LOW:
        return 'bg-green-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getPriorityText = (priority: Priority) => {
    switch (priority) {
      case Priority.URGENT:
        return '긴급';
      case Priority.HIGH:
        return '높음';
      case Priority.MEDIUM:
        return '보통';
      case Priority.LOW:
        return '낮음';
      default:
        return priority;
    }
  };

  if (!issue) {
    // 로딩 중 → 모달을 즉시 열고 스켈레톤 표시 (사용자가 반응 즉시 인지)
    if (isDetailLoading || !isDetailFetched) {
      return (
        <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
          <DialogContent className="max-w-2xl">
            <VisuallyHidden>
              <DialogTitle>이슈 로딩 중</DialogTitle>
              <DialogDescription>이슈 상세 정보를 불러오는 중입니다.</DialogDescription>
            </VisuallyHidden>
            <div className="space-y-4 py-2 animate-pulse">
              <div className="h-6 bg-gray-200 rounded w-2/3" />
              <div className="h-4 bg-gray-200 rounded w-1/3" />
              <div className="h-px bg-gray-100 my-2" />
              <div className="space-y-2">
                <div className="h-4 bg-gray-200 rounded w-full" />
                <div className="h-4 bg-gray-200 rounded w-5/6" />
                <div className="h-4 bg-gray-200 rounded w-4/6" />
              </div>
            </div>
          </DialogContent>
        </Dialog>
      );
    }

    // 쿼리 실패: 5xx·네트워크는 서버 오류 안내, 그 외(404 등)는 ‘찾을 수 없음’과 동일 톤
    if (isDetailError) {
      const httpStatus = getAxiosResponseStatus(detailQueryError);
      const isServerSideFailure = httpStatus === undefined || httpStatus >= 500;
      if (isServerSideFailure) {
        return (
          <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="max-w-sm">
              <DialogHeader>
                <DialogTitle className="flex items-center space-x-2 text-red-600">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <span>이슈를 불러오지 못했습니다</span>
                </DialogTitle>
                <DialogDescription className="pt-1 text-gray-600 leading-relaxed">
                  서버 오류가 발생했습니다. 잠시 후 다시 시도하거나 관리자에게 문의해 주세요.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="mt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium rounded-lg transition-colors"
                >
                  확인
                </button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        );
      }
    }

    // 삭제된 이슈/404 또는 성공했으나 본문 없음 → 데이터 없음 안내
    return (
      <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2 text-amber-600">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>이슈를 찾을 수 없습니다</span>
            </DialogTitle>
            <DialogDescription className="pt-1 text-gray-600 leading-relaxed">
              해당 이슈가 삭제되었거나 삭제된 프로젝트에 속해 있어 더 이상 접근할 수 없습니다.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2">
            <button
              onClick={onClose}
              className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium rounded-lg transition-colors"
            >
              확인
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <>
      {/* 완료 애니메이션 오버레이 (Portal로 렌더링) */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showCompletionAnimation && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: isClosing || isMessageClosing ? 0 : 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: "easeInOut" }}
              className="fixed inset-0 bg-black/50 z-[10001] flex items-center justify-center"
              style={{ 
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                margin: 0,
                pointerEvents: isClosing || isMessageClosing ? 'none' : 'auto'
              }}
            >
              <motion.div 
                className="flex flex-col items-center justify-center space-y-6"
                animate={{ 
                  opacity: isMessageClosing ? 0 : 1
                }}
                transition={{ 
                  duration: 0.5
                }}
              >
                {/* 체크 아이콘 애니메이션 */}
                <motion.div
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ 
                    scale: 1, 
                    opacity: 1 
                  }}
                  transition={{ 
                    duration: 0.3,
                    ease: [0.34, 1.56, 0.64, 1] // 탄성 효과
                  }}
                  className="relative"
                >
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ 
                      duration: 0.3,
                      delay: 0.2
                    }}
                    className="w-24 h-24 bg-green-500 rounded-full flex items-center justify-center shadow-2xl"
                  >
                    <CheckCircle2 className="w-16 h-16 text-white" />
                  </motion.div>
                  {/* 펄스 효과 */}
                  {!isMessageClosing && (
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0.8 }}
                      animate={{ scale: 1.3, opacity: 0 }}
                      transition={{ 
                        duration: 0.8,
                        repeat: Infinity,
                        repeatDelay: 0.5
                      }}
                      className="absolute inset-0 bg-green-500 rounded-full"
                    />
                  )}
                </motion.div>
                
                {/* 완료 메시지 */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ 
                    opacity: 1, 
                    y: 0 
                  }}
                  transition={{ 
                    duration: 0.3,
                    delay: 0.2
                  }}
                  className="text-white text-2xl font-bold"
                >
                  완료되었습니다!
                </motion.div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* 삭제 완료 애니메이션 오버레이 (Portal로 렌더링) */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {showDeleteSuccessAnimation && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: isClosing || isDeleteMessageClosing ? 0 : 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: "easeInOut" }}
              className="fixed inset-0 bg-black/50 z-[10001] flex items-center justify-center"
              style={{ 
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                margin: 0,
                pointerEvents: isClosing || isDeleteMessageClosing ? 'none' : 'auto'
              }}
            >
              <motion.div 
                className="flex flex-col items-center justify-center space-y-6"
                animate={{ 
                  opacity: isDeleteMessageClosing ? 0 : 1
                }}
                transition={{ 
                  duration: 0.5
                }}
              >
                {/* 휴지통 아이콘 애니메이션 */}
                <motion.div
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ 
                    scale: 1, 
                    opacity: 1 
                  }}
                  transition={{ 
                    duration: 0.3,
                    ease: [0.34, 1.56, 0.64, 1] // 탄성 효과
                  }}
                  className="relative"
                >
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ 
                      duration: 0.3,
                      delay: 0.2
                    }}
                    className="w-24 h-24 bg-red-500 rounded-full flex items-center justify-center shadow-2xl"
                  >
                    <Trash2 className="w-16 h-16 text-white" />
                  </motion.div>
                  {/* 펄스 효과 */}
                  {!isDeleteMessageClosing && (
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0.8 }}
                      animate={{ scale: 1.3, opacity: 0 }}
                      transition={{ 
                        duration: 0.8,
                        repeat: Infinity,
                        repeatDelay: 0.5
                      }}
                      className="absolute inset-0 bg-red-500 rounded-full"
                    />
                  )}
                </motion.div>
                
                {/* 삭제 메시지 */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ 
                    opacity: 1, 
                    y: 0 
                  }}
                  transition={{ 
                    duration: 0.3,
                    delay: 0.2
                  }}
                  className="text-white text-2xl font-bold"
                >
                  삭제되었습니다!
                </motion.div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* 메인 이슈 상세 모달 */}
      <Dialog open={isOpen} onOpenChange={handleClose}>
        <DialogContent 
          className="issue-detail-modal w-full max-w-[95vw] md:max-w-[calc(100vw-18rem)] lg:max-w-[min(calc(100vw-18rem),1600px)] max-h-[90vh] md:max-h-[85vh] overflow-y-auto p-0 flex flex-col z-[10000]" 
          id="issue-detail-modal" 
          hideClose
          overlayOpacity={isClosing ? 0 : 1}
          isClosing={isClosing}
          onEscapeKeyDown={(e) => { if (imagePreviewUrl) e.preventDefault(); }}
          onInteractOutside={(e) => { if (imagePreviewUrl) e.preventDefault(); }}
        >
          <VisuallyHidden>
            <DialogTitle>이슈 상세</DialogTitle>
            <DialogDescription>이슈의 상세 정보를 확인하고 관리할 수 있습니다.</DialogDescription>
          </VisuallyHidden>
          <motion.div
            animate={{ 
              opacity: isClosing ? 0 : 1,
              x: isClosing ? 100 : 0
            }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="h-full w-full"
          >
          <AnimatePresence mode="wait">
            {issue && (
              <motion.div
                key={currentIssueId}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3, ease: "easeInOut" }}
                className="p-4 md:p-6 flex-1 flex flex-col"
              >
            {/* 헤더 */}
            <div className="mb-4 md:mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-0">
              <div className="flex items-center space-x-2 md:space-x-4">
                <div>
                  <h1 className="text-lg md:text-2xl font-bold text-gray-800">이슈 상세</h1>
                  <p className="text-xs md:text-sm text-gray-500">
                    이슈 ID: {issue.id} · {format(new Date(issue.createdAt), 'yyyy-MM-dd HH:mm', { locale: ko })}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-1.5 md:space-x-2 flex-wrap gap-2">
                {/* 되돌리기 버튼 (처리 중 상태일 때만, super_admin 또는 참조자 또는 작성자 가능) */}
                {issue.status === IssueStatus.IN_PROGRESS && (user?.role === 'super_admin' || isUserInCC() || isReporter()) && (
                  <button
                    onClick={handleRevertToPendingClick}
                    className="flex items-center space-x-1 md:space-x-2 px-2 md:px-4 py-1.5 md:py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-semibold shadow-sm text-xs md:text-sm"
                  >
                    <RotateCcw className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    <span className="hidden sm:inline">이전 단계로 돌아가기</span>
                    <span className="sm:hidden">이전 단계</span>
                  </button>
                )}
                {/* 주간 회의 안건 등록 버튼 (담당자, 생성자, 대표만) */}
                {user && canMoveToMeeting() && issue.status !== IssueStatus.MEETING && issue.status !== IssueStatus.RESOLVED && (
                  <button
                    onClick={handleMoveToMeeting}
                    className="flex items-center space-x-1 md:space-x-2 px-2 md:px-4 py-1.5 md:py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-semibold shadow-sm text-xs md:text-sm"
                  >
                    <Send className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    <span className="hidden sm:inline">회의 안건 등록</span>
                    <span className="sm:hidden">회의</span>
                  </button>
                )}
                {/* 수정 버튼 (완료된 이슈에서는 숨김, super_admin 또는 참조자 또는 생성자만 가능) */}
                {issue.status !== IssueStatus.RESOLVED && user && (user.role === 'super_admin' || isReporter() || isUserInCC()) && (
                  <button
                    onClick={() => setShowEditModal(true)}
                    className="flex items-center space-x-1 md:space-x-2 px-2 md:px-4 py-1.5 md:py-2 bg-water-blue-600 text-white rounded-lg hover:bg-water-blue-700 transition-colors font-semibold shadow-sm text-xs md:text-sm"
                  >
                    <Edit className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    <span>수정</span>
                  </button>
                )}
                {/* 삭제 버튼 (완료된 이슈에서는 숨김, super_admin 또는 참조자 또는 생성자만 가능) */}
                {issue.status !== IssueStatus.RESOLVED && user && (user.role === 'super_admin' || isReporter() || isUserInCC()) && (
                  <button
                    onClick={() => { setDeleteConfirmStep(1); setShowDeleteModal(true); }}
                    className="flex items-center space-x-1 md:space-x-2 px-2 md:px-4 py-1.5 md:py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold shadow-sm text-xs md:text-sm"
                  >
                    <Trash2 className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    <span>삭제</span>
                  </button>
                )}
              </div>
            </div>

            {/* 메인 콘텐츠 */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 md:gap-6">
              {/* 왼쪽: 상세 정보 */}
              <div className="lg:col-span-3 space-y-4 md:space-y-6 overflow-y-auto pr-0 md:pr-2">
                {/* 상태 및 메타 정보 */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 md:p-6">
                  <div className="flex items-start justify-between mb-3 md:mb-4">
                    <div className="flex items-center space-x-2 md:space-x-3 flex-1 min-w-0">
                      <div
                        className={`w-2.5 h-2.5 md:w-3 md:h-3 rounded-full ${getPriorityColor(issue.priority)} flex-shrink-0`}
                        title={getPriorityText(issue.priority)}
                      />
                      <h2 className="text-lg md:text-2xl font-bold text-gray-800 truncate">{issue.title}</h2>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 md:gap-4 text-xs md:text-sm text-gray-600">
                    <div className="flex items-center space-x-2">
                      <User className="w-4 h-4" />
                      <span>{issue.reporterName}</span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <CalendarIcon className="w-4 h-4" />
                      <span>{format(new Date(issue.createdAt), 'yyyy-MM-dd', { locale: ko })}</span>
                    </div>
                    {issue.cc && issue.cc.length > 0 && (
                      <div className="flex items-center space-x-2">
                        <User className="w-4 h-4" />
                        <span>참조: {issue.cc.map((cc: { id: string; name: string }) => cc.name).join(', ')}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* 설명 */}
                <h3 className="text-lg font-semibold text-gray-800">설명</h3>
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                  <div className="text-gray-700">
                    {issue.description ? (
                      <DescriptionRenderer
                        content={issue.description}
                        onImageClick={setImagePreviewUrl}
                      />
                    ) : (
                      <p className="text-gray-500">설명이 없습니다.</p>
                    )}
                  </div>
                  {/* 이미지 원본 크기 미리보기 모달 - body에 포털 */}
                  {createPortal(
                    <AnimatePresence>
                      {imagePreviewUrl && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="fixed inset-0 z-[10100] flex items-center justify-center bg-black/80 p-4"
                        >
                          <motion.img
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            src={imagePreviewUrl}
                            alt="원본 이미지"
                            className="max-h-[90vh] max-w-[90vw] w-auto h-auto object-contain rounded-lg shadow-2xl"
                            data-image-preview-img="true"
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>,
                    document.body
                  )}
                </div>

                {/* 첨부파일 */}
                {issue.attachments && issue.attachments.length > 0 ? (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                    <div className="flex items-center space-x-2 mb-4">
                      <Paperclip className="w-5 h-5 text-gray-600" />
                      <h3 className="text-lg font-semibold text-gray-800">첨부파일</h3>
                      <span className="text-sm text-gray-500">({issue.attachments.length}개)</span>
                    </div>
                    <div className="space-y-2">
                      {issue.attachments.map((attachment: { id: string; name: string; url?: string }) => {
                        const getFileIcon = (name: string) => {
                          const ext = name.split('.').pop()?.toLowerCase() ?? '';
                          if (['pdf'].includes(ext)) return 'text-red-500';
                          if (['doc', 'docx'].includes(ext)) return 'text-blue-500';
                          if (['xls', 'xlsx'].includes(ext)) return 'text-green-500';
                          if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) return 'text-purple-500';
                          return 'text-gray-500';
                        };

                        return (
                          <div
                            key={attachment.id}
                            className="flex items-center justify-between p-3 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200 transition-colors group"
                          >
                            <div className="flex items-center space-x-3 flex-1 min-w-0">
                              <div className={`flex-shrink-0 ${getFileIcon(attachment.name)}`}>
                                <File className="w-5 h-5" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800 truncate">{attachment.name}</p>
                              </div>
                            </div>
                            <button
                              onClick={async () => {
                                try {
                                  await filesApi.downloadFile(attachment.id, attachment.name);
                                } catch {
                                  toast.error('파일 다운로드에 실패했습니다.');
                                }
                              }}
                              className="ml-3 flex-shrink-0 p-2 text-water-blue-600 hover:bg-water-blue-50 rounded-lg transition-colors"
                              title="다운로드"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3">
                    <div className="flex items-center space-x-2">
                      <Paperclip className="w-4 h-4 text-gray-400" />
                      <p className="text-xs text-gray-500">첨부 파일이 없습니다.</p>
                    </div>
                  </div>
                )}

                {/* 연관된 이슈 */}
                {issue.relatedIssues && issue.relatedIssues.length > 0 ? (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                    <div className="flex items-center space-x-2 mb-4">
                      <LinkIcon className="w-5 h-5 text-gray-600" />
                      <h3 className="text-lg font-semibold text-gray-800">연관된 이슈</h3>
                    </div>
                    {issue.relatedIssues.length >= 2 ? (
                      <>
                        <Swiper
                          modules={[Keyboard, Mousewheel]}
                          spaceBetween={16}
                          slidesPerView={1}
                          keyboard={{ enabled: true }}
                          mousewheel={{ enabled: true, forceToAxis: true }}
                          className="related-issues-swiper"
                          onSlideChange={(swiper) => setRelatedIssuesSlideIndex(swiper.activeIndex)}
                        >
                          {issue.relatedIssues.map((rel) => {
                            const item = typeof rel === 'string' ? { id: rel, title: rel, description: '' } : rel;
                            const fullIssue = issues.find(i => i.id === item.id);
                            return (
                              <SwiperSlide key={item.id}>
                                <div
                                  onClick={() => {
                                    if (currentIssueId) setModalStack(prev => [...prev, currentIssueId]);
                                    setCurrentIssueId(item.id);
                                  }}
                                  className="flex items-center space-x-3 p-3 bg-gray-50 hover:bg-gray-100 rounded-lg cursor-pointer transition-colors border border-gray-200"
                                >
                                  <LinkIcon className="w-4 h-4 text-water-blue-600 flex-shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-gray-800 truncate">{item.title || fullIssue?.title || item.id}</p>
                                    <p className="text-xs text-gray-500">ID: {item.id}</p>
                                  </div>
                                  {fullIssue && (
                                    <span className={`px-2 py-1 text-xs font-medium rounded ${
                                      fullIssue.status === IssueStatus.PENDING ? 'bg-yellow-100 text-yellow-800' :
                                      fullIssue.status === IssueStatus.IN_PROGRESS ? 'bg-blue-100 text-blue-800' :
                                      fullIssue.status === IssueStatus.MEETING ? 'bg-purple-100 text-purple-800' :
                                      'bg-green-100 text-green-800'
                                    }`}>
                                      {getStatusText(fullIssue.status)}
                                    </span>
                                  )}
                                </div>
                              </SwiperSlide>
                            );
                          })}
                        </Swiper>
                        {/* 라디오 버튼 스타일 인디케이터 */}
                        <div className="flex items-center justify-center gap-2 mt-4">
                          {issue.relatedIssues.map((_, index) => (
                            <button
                              key={index}
                              onClick={() => {
                                // Swiper 인스턴스에 접근하여 슬라이드 이동
                                const swiperEl = document.querySelector('.related-issues-swiper') as any;
                                if (swiperEl && swiperEl.swiper) {
                                  swiperEl.swiper.slideTo(index);
                                }
                              }}
                              className={`h-2 rounded-full transition-all duration-300 ${
                                index === relatedIssuesSlideIndex
                                  ? 'bg-water-blue-600 w-8'
                                  : 'bg-gray-300 hover:bg-gray-400 w-2'
                              }`}
                              aria-label={`연관 이슈 ${index + 1}`}
                            />
                          ))}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-2">
                        {issue.relatedIssues.map((rel) => {
                          const item = typeof rel === 'string' ? { id: rel, title: rel, description: '' } : rel;
                          const fullIssue = issues.find(i => i.id === item.id);
                          return (
                            <div
                              key={item.id}
                              onClick={() => {
                                if (currentIssueId) setModalStack(prev => [...prev, currentIssueId]);
                                setCurrentIssueId(item.id);
                              }}
                              className="flex items-center space-x-3 p-3 bg-gray-50 hover:bg-gray-100 rounded-lg cursor-pointer transition-colors border border-gray-200"
                            >
                              <LinkIcon className="w-4 h-4 text-water-blue-600 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800 truncate">{item.title || fullIssue?.title || item.id}</p>
                                <p className="text-xs text-gray-500">ID: {item.id}</p>
                              </div>
                              {fullIssue && (
                                <span className={`px-2 py-1 text-xs font-medium rounded ${
                                  fullIssue.status === IssueStatus.PENDING ? 'bg-yellow-100 text-yellow-800' :
                                  fullIssue.status === IssueStatus.IN_PROGRESS ? 'bg-blue-100 text-blue-800' :
                                  fullIssue.status === IssueStatus.MEETING ? 'bg-purple-100 text-purple-800' :
                                  'bg-green-100 text-green-800'
                                }`}>
                                  {getStatusText(fullIssue.status)}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-3">
                    <div className="flex items-center space-x-2">
                      <LinkIcon className="w-4 h-4 text-gray-400" />
                      <p className="text-xs text-gray-500">연관된 이슈가 없습니다.</p>
                    </div>
                  </div>
                )}

              </div>

              {/* 오른쪽: 사이드바 */}
              <div className="lg:col-span-1">
                {/* 사이드바 영역 */}
                <div className="space-y-6 overflow-y-auto pr-2">
                {/* 상태 표시 및 완료 버튼 */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 w-full">
                  <div className="flex items-center gap-2 mb-4">
                    <h3 className="text-base font-semibold text-gray-800">이슈 상태</h3>
                    {/* 재오픈 배지 */}
                    {issue.reopened && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800 border border-orange-300">
                        재오픈됨
                      </span>
                    )}
                  </div>
                  
                  {/* 현재 상태 표시 */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-gray-600">현재 상태</span>
                      <div className="relative flex items-center">
                        {/* 상태 아이콘 영역 - 슬라이드 전환 애니메이션 */}
                        <div className="absolute -top-12 left-1/2 transform -translate-x-1/2 z-10 w-8 h-8 overflow-hidden">
                          <AnimatePresence mode="wait" initial={false}>
                            {issue.status === IssueStatus.PENDING && (
                              <motion.div
                                key="ticket-icon"
                                initial={{ 
                                  opacity: 0, 
                                  x: previousStatus === IssueStatus.IN_PROGRESS ? 20 : -20 
                                }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ 
                                  opacity: 0, 
                                  x: 20 
                                }}
                                transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1], delay: 0.05 }}
                                className="absolute inset-0 flex items-center justify-center"
                              >
                                <Ticket className="w-8 h-8 text-gray-600" />
                              </motion.div>
                            )}
                            {issue.status === IssueStatus.IN_PROGRESS && (
                              <motion.div
                                key="arrow-icon"
                                initial={{ 
                                  opacity: 0, 
                                  x: previousStatus === IssueStatus.PENDING ? -20 : 20 
                                }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ 
                                  opacity: 0, 
                                  x: -20 
                                }}
                                transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1], delay: 0.05 }}
                                className="absolute inset-0 flex items-center justify-center"
                              >
                                <ArrowBigRightDash className="w-8 h-8 text-blue-600" />
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                        <div className="relative overflow-hidden min-w-[80px]">
                          <AnimatePresence mode="wait" initial={false}>
                            <motion.span
                              key={issue.status}
                              initial={{ 
                                opacity: 0, 
                                x: previousStatus === IssueStatus.IN_PROGRESS && issue.status === IssueStatus.PENDING ? 20 : 
                                   previousStatus === IssueStatus.PENDING && issue.status === IssueStatus.IN_PROGRESS ? -20 : -20
                              }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ 
                                opacity: 0, 
                                x: previousStatus === IssueStatus.IN_PROGRESS ? -20 : 20
                              }}
                              transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1], delay: 0.1 }}
                              className={`px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(issue.status)} block text-center`}
                            >
                              {getStatusText(issue.status)}
                            </motion.span>
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 버튼 영역 - 상태에 따라 슬라이드 전환 효과 */}
                  <div className="border-t border-gray-200 pt-4 relative overflow-hidden min-h-[60px]">
                    <AnimatePresence mode="wait" initial={false}>
                      {/* 재오픈 버튼 (완료된 이슈일 때만) */}
                      {issue.status === IssueStatus.RESOLVED && user && (user.role === 'super_admin' || isReporter() || isUserInCC()) && (
                        <motion.div
                          key="reopen-button"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          transition={{ duration: 0.3 }}
                          className="flex justify-center"
                        >
                          <button
                            onClick={handleReopenTicketClick}
                            className="flex items-center gap-2 px-6 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                          >
                            <RotateCw className="w-4 h-4" />
                            재오픈
                          </button>
                        </motion.div>
                      )}

                      {issue.status === IssueStatus.AS_REQUEST &&
                        user &&
                        (user.role === 'super_admin' || isReporter() || isUserInCC()) && (
                          <motion.div
                            key="as-complete-button"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -10 }}
                            transition={{ duration: 0.3 }}
                            className="flex justify-center"
                          >
                            <button
                              type="button"
                              onClick={handleAsCompleteClick}
                              className="flex items-center gap-2 px-6 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-colors"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              AS 완료
                            </button>
                          </motion.div>
                        )}

                      {issue.status === IssueStatus.PENDING && (user?.role === 'super_admin' || isUserInCC() || isReporter()) && (
                        <motion.div
                          key="pending-button"
                          initial={{ 
                            opacity: 0, 
                            x: previousStatus === IssueStatus.IN_PROGRESS ? 20 : -20 
                          }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ 
                            opacity: 0, 
                            x: -20 
                          }}
                          transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1], delay: 0.15 }}
                          className="flex justify-center"
                        >
                          <button
                            onClick={handleStartProcessingClick}
                            className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            처리 시작
                          </button>
                        </motion.div>
                      )}

                      {issue.status === IssueStatus.IN_PROGRESS && (user?.role === 'super_admin' || isUserInCC() || isReporter()) && (
                        <motion.div
                          key="complete-button"
                          initial={{ 
                            opacity: 0, 
                            x: previousStatus === IssueStatus.PENDING ? -20 : 20 
                          }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ 
                            opacity: 0, 
                            x: 20 
                          }}
                          transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1], delay: 0.15 }}
                          className="flex justify-center"
                        >
                          <button
                            onClick={handleCompleteClick}
                            className="flex items-center gap-2 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            완료 처리
                          </button>
                        </motion.div>
                      )}

                      {issue.status === IssueStatus.MEETING && user && canMoveToMeeting() && (
                        <motion.div
                          key="cancel-meeting-button"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          transition={{ duration: 0.3 }}
                          className="flex justify-center"
                        >
                          <button
                            onClick={handleCancelMeetingClick}
                            className="flex items-center gap-2 px-6 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors"
                          >
                            <RotateCcw className="w-4 h-4" />
                            안건 등록 취소
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* 상태 설명 */}
                  <div className="mt-4 text-xs text-gray-500">
                    {issue.status === IssueStatus.PENDING && (issue.cc?.length ? '처리 시작 버튼을 클릭하여 시작하세요.' : isReporter() ? '작성자가 직접 처리할 수 있습니다.' : '참조자가 배정되지 않았습니다.')}
                    {issue.status === IssueStatus.IN_PROGRESS && '이슈을 완료하려면 완료 처리 버튼을 클릭하세요.'}
                    {issue.status === IssueStatus.MEETING && '주간 회의에서 처리될 예정입니다.'}
                    {issue.status === IssueStatus.RESOLVED && !issue.reopened && '이 이슈은 완료되었습니다.'}
                    {issue.status === IssueStatus.RESOLVED && issue.reopened && '이 이슈은 재오픈되었습니다.'}
                    {issue.reopened && issue.status !== IssueStatus.RESOLVED && '재오픈된 이슈입니다. 이슈 제기 상태부터 다시 시작합니다.'}
                    {issue.status === IssueStatus.AS_REQUEST &&
                      'AS 처리가 끝나면 아래 버튼으로 완료 처리하세요.'}
                    {issue.status === IssueStatus.AS_COMPLETE && '이 AS 요청은 완료되었습니다.'}
                  </div>

                  {/* 회의 안건 첨언 확인 버튼 */}
                  {issue.status === IssueStatus.MEETING && agendaNote && (
                    <div className="border-t border-gray-200 pt-4 mt-4">
                      <button
                        onClick={() => setShowAgendaNoteModal(true)}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 transition-colors text-sm font-medium"
                      >
                        <Send className="w-4 h-4" />
                        첨언 확인하기
                      </button>
                    </div>
                  )}
                </div>

                {/* 정보 */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
                  <h3 className="text-base font-semibold text-gray-800 mb-4">상세 정보</h3>
                  <div className="space-y-4">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">카테고리</p>
                      <p className="text-sm text-gray-800 font-medium">
                        {issue.category != null && issue.category !== ''
                          ? (categoryNameMap.get(Number(issue.category)) ?? issue.category)
                          : '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">우선순위</p>
                      <div className="flex items-center space-x-2">
                        <div className={`w-3 h-2 rounded-full ${getPriorityColor(issue.priority)}`} />
                        <p className="text-sm text-gray-800 font-medium">{getPriorityText(issue.priority)}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">생성일</p>
                      <p className="text-sm text-gray-800">
                        {format(new Date(issue.createdAt), 'yyyy-MM-dd HH:mm', { locale: ko })}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">수정일</p>
                      <p className="text-sm text-gray-800">
                        {format(new Date(issue.updatedAt), 'yyyy-MM-dd HH:mm', { locale: ko })}
                      </p>
                    </div>
                    {issue.resolvedDate && (
                      <div>
                        <p className="text-xs text-gray-500 mb-1">완료일</p>
                        <p className="text-sm text-gray-800">
                          {format(new Date(issue.resolvedDate), 'yyyy-MM-dd HH:mm', { locale: ko })}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
                </div>
              </div>
            </div>

            {/* 댓글 섹션 */}
            <div className="mt-6 border-t border-gray-200 pt-6">
              <IssueComments issue={issue} user={user} initialComments={apiComments} isReadOnly={issue.status === IssueStatus.RESOLVED && !issue.reopened} />
            </div>
              </motion.div>
            )}
          </AnimatePresence>
          </motion.div>
        </DialogContent>
      </Dialog>

      {/* 완료 확인 모달 */}
      <Dialog open={showCompleteConfirmModal} onOpenChange={setShowCompleteConfirmModal}>
        <DialogContent className="sm:max-w-[500px] z-[10002]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              이슈 완료
            </DialogTitle>
            <DialogDescription>
              정말 이슈를 완료하시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              onClick={() => setShowCompleteConfirmModal(false)}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              취소
            </button>
            <button
              onClick={handleCompleteConfirm}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              완료하기
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AS 완료 확인 모달 */}
      <Dialog open={showAsCompleteConfirmModal} onOpenChange={setShowAsCompleteConfirmModal}>
        <DialogContent className="sm:max-w-[500px] z-[10002]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-teal-600" />
              AS 완료
            </DialogTitle>
            <DialogDescription>
              정말 AS를 완료하시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <p className="text-sm text-amber-800 font-medium">이 작업은 되돌릴 수 없습니다.</p>
          </div>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setShowAsCompleteConfirmModal(false)}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleAsCompleteConfirm}
              className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition-colors font-medium flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              AS 완료하기
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 재오픈 확인 모달 */}
      <Dialog open={showReopenModal} onOpenChange={setShowReopenModal}>
        <DialogContent className="sm:max-w-[500px] z-[10002]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCw className="w-5 h-5 text-orange-600" />
              이슈 재오픈
            </DialogTitle>
            <DialogDescription>
              정말 이슈을 재오픈하시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-gray-700">
              재오픈된 이슈은 이슈 제기 상태부터 다시 시작하며, 재오픈 상태는 계속 유지됩니다.
            </p>
          </div>
          <DialogFooter>
            <button
              onClick={() => setShowReopenModal(false)}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              취소
            </button>
            <button
              onClick={handleReopenTicket}
              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-medium flex items-center gap-2"
            >
              <RotateCw className="w-4 h-4" />
              재오픈하기
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 회의 안건 첨언 확인 모달 */}
      <Dialog open={showAgendaNoteModal} onOpenChange={setShowAgendaNoteModal}>
        <DialogContent className="sm:max-w-[500px] z-[10010]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="w-5 h-5 text-purple-600" />
              회의 안건 첨언
            </DialogTitle>
            <DialogDescription>
              이 이슈을 회의 안건으로 등록할 때 작성된 첨언입니다.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            {agendaNote ? (
              <div className="bg-purple-50 border-l-4 border-purple-400 rounded p-4">
                <p className="text-sm text-purple-900 whitespace-pre-line leading-relaxed">
                  {agendaNote}
                </p>
              </div>
            ) : (
              <p className="text-sm text-gray-500">첨언이 없습니다.</p>
            )}
            {meetingAgenda?.meetingDate && (
              <div className="mt-4 text-xs text-gray-500">
                등록일: {format(new Date(meetingAgenda.meetingDate), 'yyyy-MM-dd HH:mm', { locale: ko })}
              </div>
            )}
          </div>
          <DialogFooter>
            <button
              onClick={() => setShowAgendaNoteModal(false)}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium"
            >
              확인
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 처리 시작 확인 모달 */}
      <Dialog open={showStartProcessingModal} onOpenChange={setShowStartProcessingModal}>
        <DialogContent className="sm:max-w-[500px] z-[10002]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-blue-600" />
              처리 시작 확인
            </DialogTitle>
            <DialogDescription>
              이 이슈을 처리중 상태로 변경하시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-gray-700">
              이슈이 처리중 상태로 변경되며, 작업을 시작할 준비가 되었음을 의미합니다.
            </p>
          </div>
          <DialogFooter>
            <button
              onClick={() => setShowStartProcessingModal(false)}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              취소
            </button>
            <button
              onClick={handleStartProcessingConfirm}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              처리 시작
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 대기 상태로 되돌리기 확인 모달 */}
      <Dialog open={showRevertToPendingModal} onOpenChange={setShowRevertToPendingModal}>
        <DialogContent className="sm:max-w-[500px] z-[10002]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-orange-600" />
              이전 단계로 돌아가기 확인
            </DialogTitle>
            <DialogDescription>
              이 이슈을 대기 상태로 되돌리시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-gray-700">
              이슈이 대기 상태로 변경되며, 다시 처리 시작할 수 있습니다.
            </p>
          </div>
          <DialogFooter>
            <button
              onClick={() => setShowRevertToPendingModal(false)}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              취소
            </button>
            <button
              onClick={handleRevertToPendingConfirm}
              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-medium flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              이전 단계로 돌아가기
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 안건 등록 취소 확인 모달 */}
      <Dialog open={showCancelMeetingModal} onOpenChange={setShowCancelMeetingModal}>
        <DialogContent className="sm:max-w-[500px] z-[10002]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-orange-600">
              <RotateCcw className="w-5 h-5" />
              안건 등록 취소
            </DialogTitle>
            <DialogDescription>
              회의 안건 등록을 취소하시겠습니까? 이슈가 처리중 상태로 되돌아갑니다.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-gray-700">
              이슈이 회의 안건 목록에서 제외되고, 처리중 상태로 변경됩니다.
            </p>
          </div>
          <DialogFooter>
            <button
              onClick={() => setShowCancelMeetingModal(false)}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              취소
            </button>
            <button
              onClick={handleCancelMeetingConfirm}
              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors font-medium flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              안건 등록 취소
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 회의 안건 등록 모달 */}
      <Dialog open={showMeetingModal} onOpenChange={setShowMeetingModal}>
        <DialogContent className="sm:max-w-[500px] z-[10004]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="w-5 h-5 text-purple-600" />
              회의 안건 등록
            </DialogTitle>
            <DialogDescription>
              <p>이 이슈을 회의 안건으로 등록합니다.</p>
              <p>해당 이슈가 회의 안건으로 상정된 사유을 추가할 수 있습니다.</p>
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              사유 (선택사항)
            </label>
            <textarea
              className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none transition-all"
              rows={5}
              placeholder="해당 이슈가 회의 안건으로 상정된 사유를 작성해 주세요."
              value={meetingNote}
              onChange={(e) => setMeetingNote(e.target.value)}
            />
          </div>
          <DialogFooter>
            <button
              onClick={() => {
                setShowMeetingModal(false);
                setMeetingNote('');
              }}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              취소
            </button>
            <button
              onClick={handleMeetingConfirm}
              disabled={isMeetingSubmitting}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" />
              {isMeetingSubmitting ? '등록 중...' : '등록하기'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 삭제 확인 모달 (2단계 경고) */}
      <Dialog open={showDeleteModal} onOpenChange={(open) => { setShowDeleteModal(open); if (!open) setDeleteConfirmStep(1); }}>
        <DialogContent className="sm:max-w-[520px] z-[10004] overflow-hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <Trash2 className="w-5 h-5" />
              {deleteConfirmStep === 1 ? '이슈 삭제 확인' : '최종 삭제 확인'}
            </DialogTitle>
            <DialogDescription className="pt-2 space-y-2 min-h-[100px]">
              <AnimatePresence mode="wait">
                {deleteConfirmStep === 1 ? (
                  <motion.div
                    key="step1"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-2"
                  >
                    <p>정말로 이슈를 삭제하시겠습니까?</p>
                    <p className="text-sm text-red-500 font-medium">
                      이슈를 삭제하면 되돌릴 수 없으며, 관련 댓글과 첨부파일도 함께 삭제됩니다.
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="step2"
                    initial={{ opacity: 0, scale: 0.96, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
                    className="space-y-2"
                  >
                    <p className="font-semibold text-gray-800">다시 한 번 확인해주세요.</p>
                    <p>이슈를 삭제하면 되돌릴 수 없습니다.</p>
                    <p className="text-sm text-red-600 font-medium">
                      정말로 삭제하시려면 아래 버튼을 눌러주세요.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              onClick={() => deleteConfirmStep === 1 ? setShowDeleteModal(false) : setDeleteConfirmStep(1)}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              {deleteConfirmStep === 1 ? '취소' : '돌아가기'}
            </button>
            <button
              onClick={() => deleteConfirmStep === 1 ? setDeleteConfirmStep(2) : handleDelete()}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium flex items-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              {deleteConfirmStep === 1 ? '삭제하기' : '영구 삭제'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 이슈 수정 모달 */}
      {issue && (
        <EditIssueModal
          issueId={issue.id}
          issue={issue}
          isOpen={showEditModal}
          onClose={() => setShowEditModal(false)}
          onSuccess={() => {
            // 수정 성공 시 이슈 상세 모달 새로고침을 위해 닫았다가 다시 열기
            // 또는 상태를 다시 로드하도록 처리
          }}
        />
      )}
    </>
  );
};

export default IssueDetailModal;

