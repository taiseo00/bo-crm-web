import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useApp } from '../context/AppContext';
import { completeApi, gatewayApi, parseArray } from '../api';
import { IssueStatus, Priority, StatusCode, getIssueStatusLabel } from '../types';
import { Archive, FileText, User, CheckCircle2, Search, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { motion } from 'framer-motion';
import IssueDetailModal from '../components/IssueDetailModal';

const PAGE_SIZE = 20;

const Internalizations: React.FC = () => {
  const { closedTickets: contextClosedTickets, user } = useApp();

  type CompleteItem = {
    issueSid?: number;
    id?: number | string;
    sid?: number;
    title: string;
    shortDescription?: string;
    statusCode: number;
    priority: number;
    userId?: string;
    createdBy?: string;
    reporterId?: string;
    user_id?: string;
    user_name?: string;
    created_by?: string;
    reporter_id?: string;
    user?: { userId?: string; userName?: string; user_id?: string; user_name?: string };
    createdAt: string;
    updatedAt?: string;
    comments?: unknown[];
  };

  // 무한 스크롤: 페이지 단위로 백엔드에서 로드
  const {
    data: infiniteData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetching,
  } = useInfiniteQuery({
    queryKey: ['complete', 'list', 'infinite'],
    queryFn: async ({ pageParam = 0 }) => {
      const res = await completeApi.getList({ size: PAGE_SIZE, page: pageParam as number });
      const items = parseArray<CompleteItem>(res.data);
      return {
        items,
        nextPage: items.length === PAGE_SIZE ? (pageParam as number) + 1 : undefined,
      };
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    initialPageParam: 0,
    enabled: !!user,
  });

  // 전체 로드된 아이템 평탄화
  const completeData = useMemo(
    () => infiniteData?.pages.flatMap((p) => p.items) ?? [],
    [infiniteData]
  );

  // Gateway: 전체 사용자 목록 조회
  const { data: userListData } = useQuery({
    queryKey: ['gateway', 'userList', 'internalizations'],
    queryFn: async () => {
      const res = await gatewayApi.getUserList({ size: 500 });
      return parseArray<{ userId?: string; userSid?: number; userName?: string; user_id?: string; user_name?: string }>(res.data);
    },
    enabled: !!user && completeData.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    userListData?.forEach((u) => {
      const id = String(u.userId ?? u.user_id ?? u.userSid ?? '');
      const name = String(u.userName ?? u.user_name ?? id);
      if (id) {
        map.set(id, name);
        if (u.userId) map.set(String(u.userId), name);
        if (u.user_id) map.set(String(u.user_id), name);
        if (u.userSid != null) map.set(String(u.userSid), name);
      }
    });
    return map;
  }, [userListData]);

  const getUserName = useCallback(
    (id: string | number): string => {
      if (id === '' || id == null) return '';
      return userNameMap.get(String(id)) ?? String(id);
    },
    [userNameMap]
  );

  const getReporterId = (r: CompleteItem) =>
    r.userId ?? r.createdBy ?? r.reporterId ?? r.user_id ?? r.created_by ?? r.reporter_id ?? r.user?.userId ?? r.user?.user_id ?? '';

  // 완료된 이슈 목록 변환 (일반 완료 20 · AS 완료 22)
  const closedTickets = useMemo(() => {
    if (completeData.length) {
      return completeData
        .filter(
          (r) =>
            r.statusCode === StatusCode.COMPLETED || r.statusCode === StatusCode.AS_COMPLETE
        )
        .map((r) => {
          const reporterId = getReporterId(r);
          const reporterName = r.user?.userName ?? r.user?.user_name ?? r.user_name ?? (getUserName(reporterId) || reporterId || '-');
          const sid = r.issueSid ?? r.id ?? r.sid ?? 0;
          const finalStatus =
            r.statusCode === StatusCode.AS_COMPLETE ? IssueStatus.AS_COMPLETE : IssueStatus.RESOLVED;
          return {
            id: String(sid),
            issueId: String(sid),
            issueTitle: r.title,
            issueDescription: r.shortDescription ?? '',
            finalStatus,
            updatedAt: r.updatedAt ?? r.createdAt,
            commentCount: Array.isArray(r.comments) ? r.comments.length : 0,
            priority: (r.priority === 3 ? 'URGENT' : r.priority === 2 ? 'HIGH' : r.priority === 1 ? 'MEDIUM' : 'LOW') as Priority,
            reporterId,
            reporterName,
            category: '',
            createdAt: new Date(r.createdAt),
          };
        });
    }
    return contextClosedTickets.map((t) => ({
      ...t,
      updatedAt: t.closedDate,
      commentCount: 0,
    }));
  }, [completeData, contextClosedTickets, getUserName]);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // 검색 필터 (정렬은 백엔드 updatedAt desc 기준을 그대로 유지)
  const filteredTickets = useMemo(() =>
    closedTickets.filter((ticket) => {
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      return (
        ticket.issueTitle.toLowerCase().includes(term) ||
        ticket.issueDescription.toLowerCase().includes(term)
      );
    }),
    [closedTickets, searchTerm]
  );

  // 무한 스크롤 센티넬 (목록 하단 감지)
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const getStatusColor = (status: IssueStatus) => {
    switch (status) {
      case IssueStatus.RESOLVED:
        return 'bg-green-100 text-green-800 border-green-300';
      case IssueStatus.AS_COMPLETE:
        return 'bg-teal-100 text-teal-900 border-teal-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const getStatusText = (status: IssueStatus) => getIssueStatusLabel(status);

  const getStatusIcon = (status: IssueStatus) => {
    switch (status) {
      case IssueStatus.RESOLVED:
        return <CheckCircle2 className="w-4 h-4" />;
      case IssueStatus.AS_COMPLETE:
        return <CheckCircle2 className="w-4 h-4 text-teal-700" />;
      default:
        return <FileText className="w-4 h-4" />;
    }
  };

  const getPriorityColor = (priority: Priority) => {
    switch (priority) {
      case Priority.URGENT: return 'bg-red-500';
      case Priority.HIGH:   return 'bg-orange-500';
      case Priority.MEDIUM: return 'bg-yellow-500';
      case Priority.LOW:    return 'bg-green-500';
      default:              return 'bg-gray-500';
    }
  };

  const getPriorityText = (priority: Priority) => {
    switch (priority) {
      case Priority.URGENT: return '긴급';
      case Priority.HIGH:   return '높음';
      case Priority.MEDIUM: return '보통';
      case Priority.LOW:    return '낮음';
      default:              return priority;
    }
  };

  return (
    <motion.div
      className="p-3 md:p-6 w-full"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
    >
      {/* 검색창 */}
      <motion.div
        className="bg-white rounded-xl shadow-sm border border-gray-200 p-3 md:p-4 mb-4 md:mb-6"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.4 }}
      >
        <div className="relative">
          <Search className="absolute left-2 md:left-3 top-1/2 -translate-y-1/2 w-4 h-4 md:w-5 md:h-5 text-gray-400" />
          <input
            type="text"
            placeholder="제목, 설명으로 검색..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-8 md:pl-10 pr-3 md:pr-4 py-1.5 md:py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-water-blue-500 focus:border-transparent outline-none text-xs md:text-sm"
          />
        </div>
      </motion.div>

      {/* 완료된 이슈 목록 */}
      <motion.div
        className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.4 }}
      >
        {/* 테이블 헤더 */}
        <div className="bg-gray-50 border-b border-gray-200">
          <div className="grid grid-cols-12 gap-2 md:gap-4 px-3 md:px-6 py-3 md:py-4 text-xs md:text-sm font-semibold text-gray-600 uppercase tracking-wide">
            <div className="col-span-1 hidden md:block">이슈ID</div>
            <div className="col-span-7 md:col-span-4">제목</div>
            <div className="col-span-2 hidden md:block">등록자</div>
            <div className="col-span-2 md:col-span-1">우선순위</div>
            <div className="hidden md:block md:col-span-1">댓글</div>
            <div className="hidden md:block md:col-span-1">등록일</div>
            <div className="col-span-3 md:col-span-1">수정일</div>
            <div className="col-span-1 hidden xl:block">상태</div>
          </div>
        </div>

        {/* 테이블 본문 */}
        {filteredTickets.length > 0 ? (
          <div className="divide-y divide-gray-200">
            {filteredTickets.map((ticket, index) => (
              <motion.div
                key={ticket.id}
                className="grid grid-cols-12 gap-2 md:gap-4 px-3 md:px-6 py-3 md:py-4 hover:bg-gray-50 cursor-pointer transition-colors"
                onClick={() => {
                  setSelectedIssueId(ticket.issueId);
                  setIsModalOpen(true);
                }}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 + index * 0.02, duration: 0.3 }}
              >
                {/* 번호 */}
                <div className="col-span-1 hidden md:flex items-center">
                  <span className="text-xs md:text-sm text-gray-500 font-medium">{ticket.id}</span>
                </div>

                {/* 제목 */}
                <div className="col-span-7 md:col-span-4 flex items-center min-w-0">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <div className="flex-1 min-w-0">
                      <h3 className="text-xs md:text-sm font-semibold text-gray-800 hover:text-water-blue-600 transition-colors truncate">
                        {ticket.issueTitle}
                      </h3>
                      <p className="text-xs text-gray-500 truncate mt-0.5 md:hidden flex items-center gap-1">
                        <User className="w-3 h-3 text-gray-400 flex-shrink-0" />
                        {ticket.reporterName || '-'}
                      </p>
                      {ticket.issueDescription && (
                        <p className="text-xs text-gray-500 truncate mt-0.5 hidden lg:block">
                          {ticket.issueDescription}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* 등록자 */}
                <div className="col-span-2 hidden md:flex items-center">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                    <span className="text-xs md:text-sm text-gray-700 truncate">{ticket.reporterName || ticket.reporterId || '-'}</span>
                  </div>
                </div>

                {/* 우선순위 */}
                <div className="col-span-2 md:col-span-1 flex items-center">
                  <div className="flex items-center gap-1">
                    <div className={`w-2 h-2 rounded-full ${getPriorityColor(ticket.priority)}`} />
                    <span className="text-xs md:text-sm text-gray-700">{getPriorityText(ticket.priority)}</span>
                  </div>
                </div>

                {/* 댓글 갯수 */}
                <div className="hidden md:flex md:col-span-1 items-center">
                  <span className="text-xs md:text-sm text-gray-700">{ticket.commentCount ?? 0}개</span>
                </div>

                {/* 등록일 */}
                <div className="hidden md:flex md:col-span-1 items-center">
                  <span className="text-xs md:text-sm text-gray-600">
                    {format(new Date(ticket.createdAt), 'yyyy-MM-dd', { locale: ko })}
                  </span>
                </div>

                {/* 수정일 */}
                <div className="col-span-3 md:col-span-1 flex items-center">
                  <span className="text-xs text-gray-600 font-medium">
                    <span className="md:hidden">{format(new Date(ticket.updatedAt), 'MM/dd', { locale: ko })}</span>
                    <span className="hidden md:inline">{format(new Date(ticket.updatedAt), 'yyyy-MM-dd', { locale: ko })}</span>
                  </span>
                </div>

                {/* 상태 (아이콘만 표시 - 완료된 이슈 페이지라 텍스트 줄바꿈 이슈 방지) */}
                <div className="col-span-1 hidden xl:flex items-center">
                  <span className={`px-2 py-1 text-xs font-medium rounded-full border flex items-center justify-center ${getStatusColor(ticket.finalStatus)}`} title={getStatusText(ticket.finalStatus)}>
                    {getStatusIcon(ticket.finalStatus)}
                  </span>
                </div>
              </motion.div>
            ))}

            {/* 무한 스크롤 센티넬 */}
            <div ref={sentinelRef} className="py-4 flex justify-center">
              {isFetchingNextPage && (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  불러오는 중...
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-12 text-center">
            {isFetching ? (
              <div className="flex flex-col items-center gap-3 text-gray-500">
                <Loader2 className="w-10 h-10 animate-spin text-gray-300" />
                <p className="text-sm">불러오는 중...</p>
              </div>
            ) : (
              <>
                <Archive className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-semibold text-gray-800 mb-2">완료된 이슈가 없습니다</h3>
                <p className="text-gray-500">
                  {searchTerm
                    ? '검색 조건에 맞는 완료된 이슈가 없습니다.'
                    : '아직 완료된 이슈가 없습니다. 이슈 목록이나 주간 회의에서 이슈를 종료하면 여기에 보관됩니다.'}
                </p>
              </>
            )}
          </div>
        )}
      </motion.div>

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

export default Internalizations;
