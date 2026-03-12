import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useApp } from '../context/AppContext';
import { meetingsApi, issuesApi, filesApi, parseArray } from '../api';
import { invalidateOnStatusChange } from '../query/invalidateDashboard';
import { useUserNames } from '../hooks/useUserNames';
import { Priority, IssueStatus, RankLevel, StatusCode } from '../types';
import { Calendar as CalendarIcon, CheckCircle2, FileText, Clock, Search, Filter, ArrowUpDown, X, User, Paperclip, Link as LinkIcon, ExternalLink, ArrowLeft, File, Download } from 'lucide-react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { stripHtmlAndMarkdown } from '../utils/stripContent';
import { motion } from 'framer-motion';
import { getDaysSinceCreation } from '../utils/ticket';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import IssueDetailModal from '../components/IssueDetailModal';
import DescriptionRenderer from '../components/DescriptionRenderer';

// 리스트 아이템 컴포넌트
const AgendaListItem: React.FC<{
  ticket: any;
  isSelected: boolean;
  onClick: () => void;
  getPriorityColor: (priority: Priority) => string;
  getPriorityText: (priority: Priority) => string;
  index: number;
}> = ({ ticket, isSelected, onClick, getPriorityColor, getPriorityText, index }) => {
      return (
    <motion.div
      onClick={onClick}
      className={`p-3 md:p-4 border-b border-gray-200 cursor-pointer transition-colors ${
        isSelected
          ? 'bg-blue-50 border-l-4 border-l-blue-600'
          : 'bg-white hover:bg-gray-50'
      }`}
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25, delay: index * 0.03 }}
    >
      <div className="flex items-center gap-2 md:gap-3 mb-1.5 md:mb-2">
        <div className={`w-2.5 h-2.5 md:w-3 md:h-3 rounded-full flex-shrink-0 ${getPriorityColor(ticket.priority)}`} />
        <span className="px-1.5 md:px-2 py-0.5 md:py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-medium flex-shrink-0">
          {getPriorityText(ticket.priority)}
        </span>
      </div>
      <h3 className="text-xs md:text-sm font-semibold text-gray-800 line-clamp-2">{ticket.title}</h3>
    </motion.div>
  );
};

// 상세 뷰 컴포넌트
const DetailView: React.FC<{
  ticket: any;
  agenda: any;
  onComplete: (ticketId: string) => void;
  onViewDetail?: (ticketId: string) => void;
  getPriorityColor: (priority: Priority) => string;
  getPriorityText: (priority: Priority) => string;
  index: number;
}> = ({ ticket, agenda, onComplete, onViewDetail, getPriorityColor, getPriorityText }) => {
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const daysSinceCreation = getDaysSinceCreation(new Date(ticket.createdAt));

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* 스크롤 영역: 헤더 ~ 회의 안건 첨언 */}
      <div className="flex-1 min-h-0 overflow-y-auto">
      {/* 헤더 */}
      <div className="border-b border-gray-200 pb-3 md:pb-4 mb-4 md:mb-5">
        <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-3 flex-wrap">
          <div className={`w-2.5 h-2.5 md:w-3 md:h-3 rounded-full ${getPriorityColor(ticket.priority)}`} />
          <span className="px-2 md:px-3 py-0.5 md:py-1 bg-blue-100 text-blue-800 rounded-full text-xs md:text-sm font-medium">
            {getPriorityText(ticket.priority)}
          </span>
          <span className="text-xs md:text-sm text-gray-500 font-medium">#{ticket.id}</span>
        </div>
        <h2 className="text-lg md:text-2xl font-bold text-gray-800 mb-3 md:mb-4">{ticket.title}</h2>
      </div>

      {/* 기본 정보 */}
      <div className="mb-4 md:mb-5">
        <h3 className="text-xs md:text-sm font-semibold text-gray-700 mb-2 md:mb-3">기본 정보</h3>
        <div className="bg-white rounded-lg p-3 md:p-4 border border-gray-200 space-y-2 md:space-y-3">
          <div className="flex items-center gap-2 text-xs md:text-sm">
            <User className="w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 flex-shrink-0" />
            <span className="text-gray-600">등록자:</span>
            <span className="text-gray-800 font-medium truncate">{ticket.reporterName}</span>
          </div>
          <div className="flex items-center gap-2 text-xs md:text-sm">
            <CalendarIcon className="w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 flex-shrink-0" />
            <span className="text-gray-600">생성일:</span>
            <span className="text-gray-800">{format(new Date(ticket.createdAt), 'yyyy년 MM월 dd일 HH:mm', { locale: ko })}</span>
          </div>
          <div className="flex items-center gap-2 text-xs md:text-sm">
            <Clock className="w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 flex-shrink-0" />
            <span className="text-gray-600">경과일:</span>
            <span className="text-gray-800 font-medium">{daysSinceCreation}일</span>
          </div>
          {ticket.category && (
            <div className="flex items-center gap-2 text-xs md:text-sm">
              <span className="text-gray-600">카테고리:</span>
              <span className="text-gray-800 font-medium truncate">{ticket.category}</span>
            </div>
          )}
        </div>
      </div>

      {/* 설명 */}
      <div className="mb-4 md:mb-5">
        <h3 className="text-xs md:text-sm font-semibold text-gray-700 mb-2">설명</h3>
        <div className="bg-white rounded-lg p-3 md:p-4 border border-gray-200">
          <div className="text-xs md:text-sm text-gray-700 leading-relaxed [&_.prose]:text-inherit">
            {ticket.description ? (
              <DescriptionRenderer
                content={ticket.description}
                compact
                onImageClick={setImagePreviewUrl}
              />
            ) : (
              <p className="text-gray-500">설명이 없습니다.</p>
            )}
          </div>
          {imagePreviewUrl &&
            typeof document !== 'undefined' &&
            createPortal(
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="fixed inset-0 z-[10100] flex items-center justify-center bg-black/80 p-4"
                onClick={() => setImagePreviewUrl(null)}
              >
                <button
                  type="button"
                  className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                  onClick={() => setImagePreviewUrl(null)}
                  aria-label="닫기"
                >
                  <X className="w-6 h-6" />
                </button>
                <motion.img
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  src={imagePreviewUrl}
                  alt="원본 이미지"
                  className="max-h-[90vh] max-w-[90vw] w-auto h-auto object-contain rounded-lg shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                />
              </motion.div>,
              document.body
            )}
        </div>
      </div>

      {/* 참조자 */}
      {ticket.cc && ticket.cc.length > 0 && (
        <div className="mb-4 md:mb-5">
          <h3 className="text-xs md:text-sm font-semibold text-gray-700 mb-2">참조자</h3>
          <div className="bg-white rounded-lg p-3 md:p-4 border border-gray-200">
            <div className="flex flex-wrap gap-1.5 md:gap-2">
              {ticket.cc.map((cc: any) => (
                <span
                  key={cc.id}
                  className="inline-flex items-center gap-1 px-2 md:px-3 py-0.5 md:py-1 bg-blue-50 text-blue-700 rounded-full text-xs md:text-sm"
                >
                  <User className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{cc.name}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 첨부 파일 - GET /api/files/download/{fileSid} */}
      {ticket.attachments && ticket.attachments.length > 0 && (
        <div className="mb-4 md:mb-5">
          <h3 className="text-xs md:text-sm font-semibold text-gray-700 mb-2">첨부 파일</h3>
          <div className="bg-white rounded-lg p-3 md:p-4 border border-gray-200">
            <div className="space-y-2">
              {ticket.attachments.map((attachment: { id: string; name: string; size?: number }) => (
                  <div key={attachment.id} className="flex items-center justify-between gap-2 p-2 bg-gray-50 hover:bg-gray-100 rounded-lg border border-gray-200">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <File className="w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 flex-shrink-0" />
                      <span className="truncate text-xs md:text-sm text-gray-700">{attachment.name}</span>
                      {attachment.size != null && attachment.size > 0 && (
                        <span className="text-xs text-gray-500 flex-shrink-0">
                          ({(attachment.size / 1024 / 1024).toFixed(2)} MB)
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await filesApi.downloadFile(attachment.id, attachment.name);
                        } catch {
                          alert('파일 다운로드에 실패했습니다.');
                        }
                      }}
                      className="p-1.5 text-water-blue-600 hover:bg-water-blue-50 rounded transition-colors flex-shrink-0"
                      title="다운로드"
                    >
                      <Download className="w-3.5 h-3.5 md:w-4 md:h-4" />
                    </button>
                  </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 연관 이슈 */}
      {ticket.relatedIssues && ticket.relatedIssues.length > 0 && (
        <div className="mb-4 md:mb-5">
          <h3 className="text-xs md:text-sm font-semibold text-gray-700 mb-2">연관 이슈</h3>
          <div className="bg-white rounded-lg p-3 md:p-4 border border-gray-200">
            <div className="space-y-1.5 md:space-y-2">
              {ticket.relatedIssues.map((rel: { id: string; title?: string } | string) => {
                const item = typeof rel === 'string' ? { id: rel } : rel;
                return (
                  <div key={item.id} className="flex items-center gap-2 text-xs md:text-sm text-gray-700">
                    <LinkIcon className="w-3.5 h-3.5 md:w-4 md:h-4 text-gray-400 flex-shrink-0" />
                    <span className="truncate">{item.title ? `${item.title} (ID: ${item.id})` : `이슈 ID: ${item.id}`}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 회의 안건 첨언 */}
      {agenda?.notes && (
        <div className="mb-4 md:mb-5">
          <h3 className="text-xs md:text-sm font-semibold text-gray-700 mb-2">회의 안건 첨언</h3>
          <div className="bg-purple-50 border-l-4 border-purple-400 rounded-lg p-3 md:p-4">
            <p className="text-xs md:text-sm text-purple-900 whitespace-pre-wrap leading-relaxed">{agenda.notes}</p>
          </div>
          {agenda?.meetingDate && (
            <p className="text-xs text-gray-500 mt-2">
              등록일: {format(new Date(agenda.meetingDate), 'yyyy년 MM월 dd일 HH:mm', { locale: ko })}
            </p>
          )}
        </div>
      )}

      </div>

      {/* 상세보기 / 완료 버튼 (하단 고정) */}
      <div className="flex-shrink-0 pt-4 md:pt-5 border-t border-gray-200 bg-gray-50 space-y-2">
        {onViewDetail && (
          <button
            type="button"
            onClick={() => onViewDetail(ticket.id)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 md:py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors text-xs md:text-sm font-medium"
          >
            <ExternalLink className="w-4 h-4 md:w-5 md:h-5" />
            상세보기
          </button>
        )}
        <button
          onClick={() => onComplete(ticket.id)}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 md:py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-xs md:text-sm font-medium shadow-sm"
        >
          <CheckCircle2 className="w-4 h-4 md:w-5 md:h-5" />
          완료 처리
        </button>
      </div>
    </div>
  );
};



const MeetingAgendas: React.FC = () => {
  const queryClient = useQueryClient();
  const { issues, updateIssueStatus, meetingAgendas, user } = useApp();
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [removedTicketIds, setRemovedTicketIds] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'priority' | 'title'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // 권한 체크 함수: super_admin 또는 참조자 또는 작성자 또는 대표급 이상 조회 가능
  const canViewMeetingAgenda = (issue: any) => {
    if (!user) return false;
    
    // 총괄 관리자는 모든 이슈 조회 가능
    if (user.role === 'super_admin') return true;
    
    // 작성자인지 확인
    const isReporter = issue.reporterId === user.id || issue.reporterId === user.username;
    if (isReporter) return true;
    
    // 참조자인지 확인
    const isReferenced = issue.cc?.some((ccUser: any) => ccUser.id === user.id || ccUser.id === user.username);
    if (isReferenced) return true;
    
    // 대표급 이상인지 확인 (DAEPIO = 10)
    const isRepresentativeOrAbove = RankLevel[user.rank] >= RankLevel.DAEPIO;
    if (isRepresentativeOrAbove) return true;
    
    return false;
  };

  const isDev = import.meta.env.DEV;

  /** API 응답에서 이슈 식별자 추출 (issueSid, id, sid 지원) */
  const getIssueSid = (item: { issueSid?: number; id?: number | string; sid?: number }): number => {
    if (item.issueSid != null) return Number(item.issueSid);
    if (item.id != null) return Number(item.id);
    if (item.sid != null) return Number(item.sid);
    return 0;
  };

  // API: 회의 안건 조회 (meetings 전용 API 우선, 비어 있으면 이슈 목록에서 statusCode 11 필터)
  const { data: meetingsData } = useQuery({
    queryKey: ['meetings', 'list'],
    queryFn: async () => {
      const res = await meetingsApi.getList();
      if (isDev) console.log('[MeetingAgendas] meetings API raw:', res.data);
      const fromMeetings = parseArray<{ issueSid?: number; id?: number | string; sid?: number; title: string; description?: string; statusCode: number; priority: number; userId: string; referenceIds?: string[]; createdAt: string; meetingDate?: string }>(res.data);
      if (isDev) console.log('[MeetingAgendas] meetings parsed:', { count: fromMeetings.length, source: 'meetings', items: fromMeetings });
      if (fromMeetings.length > 0) return fromMeetings;
      // meetings API가 비어 있으면 이슈 목록에서 회의 예정(statusCode 11)만 추출
      const issuesRes = await issuesApi.getList();
      const allIssues = parseArray<{ issueSid?: number; id?: number | string; title: string; shortDescription?: string; statusCode: number | string; priority: number; userId: string; referenceIds?: string[]; createdAt: string }>(issuesRes.data);
      const fallback = allIssues
        .filter((i) => Number(i.statusCode) === StatusCode.SCHEDULED)
        .map((i) => {
          const sid = (i as { issueSid?: number; id?: number | string }).issueSid ?? (i as { issueSid?: number; id?: number | string }).id;
          return {
          issueSid: sid != null ? Number(sid) : 0,
          title: i.title,
          description: i.shortDescription,
          statusCode: Number(i.statusCode),
          priority: i.priority,
          userId: i.userId,
          referenceIds: i.referenceIds ?? [],
          createdAt: i.createdAt,
        };
        });
      if (isDev) console.log('[MeetingAgendas] fallback from issues:', { allCount: allIssues.length, scheduledCount: fallback.length, source: 'issues', items: fallback });
      return fallback;
    },
    enabled: !!user,
  });

  const userIds = useMemo(() => {
    const ids = new Set<string>();
    meetingsData?.forEach((t) => {
      t.userId && ids.add(t.userId);
      t.referenceIds?.forEach((id) => id && ids.add(id));
    });
    issues.forEach((i) => {
      i.reporterId && ids.add(i.reporterId);
      i.cc?.forEach((c) => c.id && ids.add(c.id));
    });
    return Array.from(ids);
  }, [meetingsData, issues]);

  const { getUserName } = useUserNames(userIds);

  // 회의 이슈: API 우선, 없으면 로컬(MEETING 상태 이슈) (userId → userName)
  const meetingTickets = useMemo(() => {
    if (meetingsData?.length) {
      return meetingsData
        .filter((t) => {
          const sid = getIssueSid(t as { issueSid?: number; id?: number | string; sid?: number });
          return sid > 0 && !removedTicketIds.has(String(sid));
        })
        .map((t) => {
          const sid = getIssueSid(t as { issueSid?: number; id?: number | string; sid?: number });
          return {
          id: String(sid),
          title: t.title,
          description: t.description ?? '',
          status: IssueStatus.MEETING,
          priority: (t.priority === 3 ? 'URGENT' : t.priority === 2 ? 'HIGH' : t.priority === 1 ? 'MEDIUM' : 'LOW') as Priority,
          reporterId: t.userId,
          reporterName: getUserName(t.userId) || t.userId,
          cc: (t.referenceIds ?? []).map((id) => ({ id, name: getUserName(id) || id })),
          readLevel: 'SAWON' as const,
          createdAt: new Date(t.createdAt),
          updatedAt: new Date(t.createdAt),
          category: '',
        };
        });
    }
    return issues.filter(issue => {
      if (removedTicketIds.has(issue.id)) return false;
      if (issue.status !== IssueStatus.MEETING) return false;
      return canViewMeetingAgenda(issue);
    });
  }, [meetingsData, issues, removedTicketIds, user, getUserName]);

  // 검색 및 정렬된 목록
  const filteredAndSortedTickets = useMemo(() => {
    let filtered = meetingTickets.filter(ticket => {
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      return (
        ticket.title.toLowerCase().includes(term) ||
        stripHtmlAndMarkdown(ticket.description ?? '').toLowerCase().includes(term) ||
        ticket.reporterName.toLowerCase().includes(term)
      );
    });

    // 정렬
    filtered.sort((a, b) => {
      let comparison = 0;
      
      switch (sortBy) {
        case 'date':
          comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
          break;
        case 'priority':
          const priorityOrder = { [Priority.URGENT]: 4, [Priority.HIGH]: 3, [Priority.MEDIUM]: 2, [Priority.LOW]: 1 };
          comparison = (priorityOrder[a.priority] || 0) - (priorityOrder[b.priority] || 0);
          break;
        case 'title':
          comparison = a.title.localeCompare(b.title, 'ko');
          break;
      }
      
      return sortOrder === 'asc' ? comparison : -comparison;
    });

    return filtered;
  }, [meetingTickets, searchTerm, sortBy, sortOrder]);

  // 회의 안건 종합 로깅 (디버깅용)
  useEffect(() => {
    if (isDev && user && (meetingsData ?? meetingTickets.length > 0)) {
      console.log('[MeetingAgendas] 회의 안건 종합', {
        meetingsDataCount: meetingsData?.length ?? 0,
        meetingTicketsCount: meetingTickets.length,
        filteredCount: filteredAndSortedTickets.length,
        source: meetingsData?.length ? 'meetings API' : meetingTickets.length ? 'issues fallback' : 'context',
      });
    }
  }, [isDev, user, meetingsData, meetingTickets.length, filteredAndSortedTickets.length]);

  // 선택된 이슈
  const selectedTicket = selectedId ? filteredAndSortedTickets.find(t => t.id === selectedId) : null;
  const selectedAgenda = selectedTicket ? meetingAgendas.find(a => a.issueId === selectedTicket.id) : null;
  const selectedIndex = selectedTicket ? filteredAndSortedTickets.findIndex(t => t.id === selectedId) : -1;

  // 선택된 이슈의 상세(첨부파일 포함) 조회
  const { data: selectedIssueDetail } = useQuery({
    queryKey: ['issue', 'detail', selectedTicket?.id],
    queryFn: async () => {
      const res = await issuesApi.getDetail(selectedTicket!.id);
      return res?.data;
    },
    enabled: !!selectedTicket?.id,
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['issues', 'categories'],
    queryFn: async () => {
      const res = await issuesApi.getCategories();
      return parseArray<{ code: number; name: string }>(res?.data ?? []);
    },
  });
  const categoryNameMap = useMemo(() => {
    const map = new Map<number, string>();
    (categoriesData ?? []).forEach((c) => map.set(c.code, c.name));
    return map;
  }, [categoriesData]);

  /** API 응답의 첨부파일을 { id, name, url? } 형식으로 정규화 */
  const normalizeAttachments = (raw: Record<string, unknown> | null | undefined): Array<{ id: string; name: string; url?: string }> => {
    if (!raw || typeof raw !== 'object') return [];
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

  /** API 응답의 연관 이슈를 { id, title }[] 형식으로 정규화 (API: [{ issueSid, title }] | string[]) */
  const normalizeRelatedIssues = (raw: unknown): Array<{ id: string; title?: string }> => {
    if (!Array.isArray(raw) || raw.length === 0) return [];
    return raw
      .map((item) => {
        if (item != null && typeof item === 'object' && 'issueSid' in item) {
          const o = item as { issueSid: number; title?: string };
          const id = String(o.issueSid);
          return id ? { id, title: o.title } : null;
        }
        if (typeof item === 'string' && item) return { id: item, title: undefined };
        return null;
      })
      .filter((x): x is { id: string; title?: string } => x != null);
  };

  // 상세 API 응답(첨부파일, 연관이슈, 카테고리)을 병합한 표시용 티켓
  const displayTicket = useMemo(() => {
    if (!selectedTicket) return null;
    const raw = selectedIssueDetail as Record<string, unknown> | undefined;
    const detailAttachments = raw ? normalizeAttachments(raw) : undefined;
    const attachments = detailAttachments?.length ? detailAttachments : selectedTicket.attachments;
    const rawRelated = raw?.relatedIssues ?? selectedTicket.relatedIssues;
    const relatedIssues = Array.isArray(rawRelated) ? normalizeRelatedIssues(rawRelated) : [];
    const rawCategory = raw?.category != null ? String(raw.category) : selectedTicket.category;
    const category =
      rawCategory != null && rawCategory !== ''
        ? (categoryNameMap.get(Number(rawCategory)) ?? rawCategory)
        : rawCategory;
    return { ...selectedTicket, attachments, relatedIssues, category };
  }, [selectedTicket, selectedIssueDetail, categoryNameMap]);

  // 좁은 화면( md 미만 ) 여부 — 좁을 땐 목록부터 보이도록 자동 선택 안 함
  const [isNarrowViewport, setIsNarrowViewport] = useState(
    typeof window !== 'undefined' ? !window.matchMedia('(min-width: 768px)').matches : true
  );
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 768px)');
    const handler = () => setIsNarrowViewport(!mql.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  // 넓은 화면에서만 첫 번째 아이템 자동 선택. 좁은 화면에서는 목록만 보이게 시작
  useEffect(() => {
    if (isNarrowViewport) {
      // 좁은 화면: 자동 선택만 하지 않음. 선택된 아이템이 목록에서 빠졌을 때만 해제
      if (selectedId && !filteredAndSortedTickets.find(t => t.id === selectedId)) {
        setSelectedId(null);
      }
      return;
    }
    if (!selectedId && filteredAndSortedTickets.length > 0) {
      setSelectedId(filteredAndSortedTickets[0].id);
    } else if (selectedId && !filteredAndSortedTickets.find(t => t.id === selectedId)) {
      setSelectedId(filteredAndSortedTickets.length > 0 ? filteredAndSortedTickets[0].id : null);
    }
  }, [filteredAndSortedTickets, selectedId, isNarrowViewport]);

  const handleCompleteConfirm = async () => {
    if (!selectedTicketId) return;
    const ticketId = selectedTicketId;
    setShowCompleteModal(false);
    setSelectedTicketId(null);
    try {
      await meetingsApi.complete(ticketId);
      setRemovedTicketIds(prev => new Set(prev).add(ticketId));
      if (selectedId === ticketId) setSelectedId(null);
      invalidateOnStatusChange(queryClient, ticketId);
    } catch {
      updateIssueStatus(ticketId, IssueStatus.RESOLVED, '');
      setRemovedTicketIds(prev => new Set(prev).add(ticketId));
      if (selectedId === ticketId) setSelectedId(null);
      invalidateOnStatusChange(queryClient, ticketId);
    }
  };

  const handleComplete = (ticketId: string) => {
    setSelectedTicketId(ticketId);
    setShowCompleteModal(true);
  };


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

  return (
    <motion.div
      className="flex flex-col bg-gray-50 h-screen max-h-[90vh] my-2 md:my-4 mx-2 md:mx-4 rounded-lg shadow-sm overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      {/* 메인 컨텐츠 영역 - 듀얼 패널 (좁은 화면에서도 좌측 목록 유지) */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0 min-w-0">
        {/* 왼쪽 패널 - 리스트 뷰: 최소 너비 보장으로 md 구간에서 사라지지 않음 */}
        <motion.div
          className="w-full min-w-0 flex-1 flex flex-col min-h-0 md:min-h-0 md:flex-shrink-0 md:min-w-[260px] md:w-1/2 lg:w-2/5 xl:w-1/3 md:border-r border-b md:border-b-0 border-gray-200 bg-white"
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.1, duration: 0.4 }}
        >
          {/* 검색 및 필터 영역 */}
          <div className="p-3 md:p-4 border-b border-gray-200 bg-gray-50 flex-shrink-0">
            {/* 검색창 */}
            <div className="relative mb-2 md:mb-3">
              <Search className="absolute left-2 md:left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 md:w-5 md:h-5 text-gray-400" />
              <input
                type="text"
                placeholder="제목, 설명으로 검색..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 md:pl-10 pr-7 md:pr-9 py-2 md:py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-xs md:text-sm"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 transform -translate-y-1/2 p-1 hover:bg-gray-100 rounded transition-colors"
                >
                  <X className="w-4 h-4 text-gray-400" />
                </button>
              )}
            </div>

            {/* 정렬 */}
            <div className="flex items-center gap-1.5 md:gap-2">
              <Filter className="w-4 h-4 md:w-5 md:h-5 text-gray-400 flex-shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'date' | 'priority' | 'title')}
                className="flex-1 px-2 md:px-3 py-1.5 md:py-2 border border-gray-300 rounded-lg text-xs md:text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white"
              >
                <option value="date">날짜순</option>
                <option value="priority">우선순위순</option>
                <option value="title">제목순</option>
              </select>
              <button
                onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                className="p-1.5 md:p-2 border border-gray-300 rounded-lg hover:bg-gray-100 transition-colors flex-shrink-0"
                title={sortOrder === 'asc' ? '내림차순' : '오름차순'}
              >
                <ArrowUpDown className="w-3.5 h-3.5 md:w-4 md:h-4 text-gray-600" />
              </button>
            </div>
          </div>

          {/* 리스트 영역 */}
          <div className="flex-1 overflow-y-auto">
            {filteredAndSortedTickets.length > 0 ? (
              filteredAndSortedTickets.map((ticket, index) => {
                return (
                  <AgendaListItem
                    key={ticket.id}
                    ticket={ticket}
                    isSelected={selectedId === ticket.id}
                    onClick={() => setSelectedId(ticket.id)}
                    getPriorityColor={getPriorityColor}
                    getPriorityText={getPriorityText}
                    index={index}
                  />
                );
              })
            ) : (
              <motion.div
                className="p-8 text-center text-gray-500"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3 }}
              >
                <CalendarIcon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-sm">
                  {searchTerm ? '검색 결과가 없습니다.' : '회의 안건이 없습니다.'}
                </p>
              </motion.div>
            )}
          </div>
        </motion.div>

        {/* 오른쪽 패널 - 상세 뷰 (md 이상에서만 나란히 표시) */}
        <motion.div
          className="flex-1 min-w-0 bg-gray-50 hidden md:flex overflow-hidden min-h-0"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2, duration: 0.4 }}
        >
          {displayTicket ? (
            <motion.div
              className="w-full p-4 md:p-6 flex flex-col min-h-0"
              key={displayTicket.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.25 }}
            >
              <DetailView
                ticket={displayTicket}
                agenda={selectedAgenda}
                onComplete={handleComplete}
                onViewDetail={(ticketId) => {
                  setSelectedIssueId(ticketId);
                  setIsModalOpen(true);
                }}
                getPriorityColor={getPriorityColor}
                getPriorityText={getPriorityText}
                index={selectedIndex}
              />
            </motion.div>
          ) : (
            <motion.div
              className="w-full flex items-center justify-center p-6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.3 }}
            >
              <div className="text-center text-gray-400">
                <FileText className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                <p className="text-lg font-medium text-gray-500">항목을 선택해 주세요</p>
                <p className="text-sm text-gray-400 mt-2">왼쪽 목록에서 안건을 선택하면 상세 정보를 확인할 수 있습니다.</p>
              </div>
            </motion.div>
          )}
        </motion.div>

        {/* 모바일 상세 뷰 (전체 화면 오버레이, 사이드바/헤더 위에 표시해 버튼 클릭 가능) */}
        {selectedTicket && displayTicket && (
          <motion.div
            className="md:hidden fixed inset-0 bg-white z-[80] flex flex-col overflow-hidden"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            transition={{ type: 'tween', duration: 0.3 }}
          >
            <div className="flex-shrink-0 bg-white border-b border-gray-200 px-3 py-3 flex items-center gap-2">
              <button
                onClick={() => setSelectedId(null)}
                className="flex items-center gap-1.5 p-2 -ml-1 hover:bg-gray-100 rounded-lg transition-colors text-gray-700 flex-shrink-0"
                aria-label="목록으로 돌아가기"
              >
                <ArrowLeft className="w-5 h-5" />
                <span className="text-sm font-medium">목록</span>
              </button>
              <h2 className="text-sm font-semibold text-gray-800 truncate flex-1 min-w-0">{selectedTicket.title}</h2>
              <button
                onClick={() => setSelectedId(null)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
                aria-label="닫기"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>
            <div className="flex-1 min-h-0 p-4 flex flex-col">
              <DetailView
                ticket={displayTicket}
                agenda={selectedAgenda}
                onComplete={handleComplete}
                onViewDetail={(ticketId) => {
                  setSelectedIssueId(ticketId);
                  setIsModalOpen(true);
                }}
                getPriorityColor={getPriorityColor}
                getPriorityText={getPriorityText}
                index={selectedIndex}
              />
            </div>
          </motion.div>
        )}
      </div>

      {/* 완료 확인 모달 */}
      <Dialog open={showCompleteModal} onOpenChange={setShowCompleteModal}>
        <DialogContent className="sm:max-w-[450px] z-[10005]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              회의 완료 처리
            </DialogTitle>
            <DialogDescription>
              이 이슈를 완료 처리하시겠습니까?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              onClick={() => {
                setShowCompleteModal(false);
                setSelectedTicketId(null);
              }}
              className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              취소
            </button>
            <button
              onClick={handleCompleteConfirm}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              완료하기
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 이슈 상세 모달 */}
      <IssueDetailModal
        issueId={selectedIssueId}
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedIssueId(null);
        }}
      />
    </motion.div>
  );
};

export default MeetingAgendas;