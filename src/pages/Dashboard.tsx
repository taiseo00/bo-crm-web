import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useApp } from '../context/AppContext';
import { useUserNames } from '../hooks/useUserNames';
import { IssueStatus, statusCodeToStatus, getIssueStatusLabel } from '../types';
import { Droplets, FileText, Clock, CheckCircle2, TrendingUp, Calendar as CalendarIcon, Wrench } from 'lucide-react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { stripHtmlAndMarkdown } from '../utils/stripContent';
import { motion } from 'framer-motion';
import CountUp from 'react-countup';
import Calendar from '../components/Calendar';
import IssueDetailModal from '../components/IssueDetailModal';
import { dashboardApi, issuesApi, meetingsApi, parseArray, parseObject } from '../api';

/** 대시보드가 열려 있을 때 SSE와 무관하게 1분마다 자동 새로고침 */
const DASHBOARD_REFETCH_INTERVAL_MS = 1 * 60 * 1000;

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { issues, user } = useApp();

  const isDev = import.meta.env.DEV;

  // API: /api/issues/dashboard/counts
  const { data: countsData } = useQuery({
    queryKey: ['dashboard', 'counts'],
    queryFn: async () => {
      const res = await dashboardApi.getCounts();
      if (isDev) console.log('[Dashboard] counts raw:', res.data);
      const raw = parseObject<{
        inProgressCount?: number;
        myCount?: number;
        totalCount?: number;
        completedCount?: number;
        meetingCount?: number;
        asRequestCount?: number;
        asCompleteCount?: number;
      }>(res.data) ?? res.data ?? {};
      const parsed = {
        inProgressCount: 0,
        myCount: 0,
        totalCount: 0,
        completedCount: 0,
        meetingCount: 0,
        asRequestCount: 0,
        asCompleteCount: 0,
        ...raw,
      };
      if (isDev) console.log('[Dashboard] counts parsed:', parsed);
      return parsed;
    },
    enabled: !!user,
    refetchInterval: DASHBOARD_REFETCH_INTERVAL_MS,
  });

  // API: 이슈 목록 조회 후 권한 필터 적용하여 최근 이슈 4건 (내가 볼 수 있는 이슈만)
  const { data: recentListData } = useQuery({
    queryKey: ['issues', 'list'],
    queryFn: async () => {
      const res = await issuesApi.getList();
      if (isDev) console.log('[Dashboard] recent list raw:', res.data);
      return parseArray<{ issueSid: number; userId: string; title: string; statusCode: number | string; referenceIds?: string[]; createdAt: string }>(res.data);
    },
    enabled: !!user,
    refetchInterval: DASHBOARD_REFETCH_INTERVAL_MS,
  });

  // API: /api/issues/dashboard/myissue (내가 참조된 이슈 5건)
  const { data: myIssueData } = useQuery({
    queryKey: ['dashboard', 'myissue'],
    queryFn: async () => {
      const res = await dashboardApi.getMyIssue();
      if (isDev) console.log('[Dashboard] myissue raw:', res.data);
      const parsed = parseArray<{ issueSid: number; title: string; createdAt: string; statusCode: number }>(res.data);
      if (isDev) console.log('[Dashboard] myissue parsed:', parsed);
      return parsed;
    },
    enabled: !!user,
    refetchInterval: DASHBOARD_REFETCH_INTERVAL_MS,
  });

  // API: /api/issues/dashboard/raise (내가 제기한 이슈 1건)
  const { data: raiseData } = useQuery({
    queryKey: ['dashboard', 'raise'],
    queryFn: async () => {
      const res = await dashboardApi.getRaise();
      if (isDev) console.log('[Dashboard] raise raw:', res.data);
      const raw = parseObject<{ issueSid?: number; title?: string; statusCode?: number; createdAt?: string }>(res.data) ?? res.data;
      const parsed = raw && (raw.issueSid != null || raw.title) ? raw : null;
      if (isDev) console.log('[Dashboard] raise parsed:', parsed);
      return parsed;
    },
    enabled: !!user,
    refetchInterval: DASHBOARD_REFETCH_INTERVAL_MS,
  });

  // API: /api/issues/meetings (회의 안건 - GET)
  const { data: meetingData } = useQuery({
    queryKey: ['meetings', 'list'],
    queryFn: async () => {
      const res = await meetingsApi.getList();
      if (isDev) console.log('[Dashboard] meeting raw:', res.data);
      const parsed = parseArray<{ issueSid: number; title: string; meetingDate?: string; createdAt?: string; statusCode?: number }>(res.data).slice(0, 3);
      if (isDev) console.log('[Dashboard] meeting parsed:', parsed);
      return parsed;
    },
    enabled: !!user,
    refetchInterval: DASHBOARD_REFETCH_INTERVAL_MS,
  });
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // 권한 기준 필터링 함수 (총괄 관리자는 모든 이슈 확인 가능, 그 외는 생성자/참조자만)
  const canViewIssue = (issue: typeof issues[0]) => {
    if (user?.role === 'super_admin') return true;
    if (!user) return false;
    return (
      issue.reporterId === user.id ||
      issue.assigneeId === user.id ||
      issue.cc?.some(ccUser => ccUser.id === user.id)
    );
  };

  // 권한 체크 후 이슈 필터링 (회의 안건 상태 및 완료된 이슈 제외)
  const visibleIssues = issues.filter(issue => 
    canViewIssue(issue) && 
    issue.status !== IssueStatus.MEETING && 
    issue.status !== IssueStatus.RESOLVED &&
    issue.status !== IssueStatus.AS_COMPLETE
  );

  // 최근 이슈 권한 필터 (총괄 관리자: 전체, 그 외: 생성자 또는 참조자만)
  const canViewRecentIssue = (r: { userId?: string; referenceIds?: string[] }) => {
    if (user?.role === 'super_admin') return true;
    if (!user) return false;
    return (
      r.userId === user.id ||
      r.userId === user.username ||
      r.referenceIds?.some((id) => id === user.id || id === user.username) === true
    );
  };

  // userId 목록 (API + 로컬 이슈에서 수집)
  const userIds = useMemo(() => {
    const ids = new Set<string>();
    recentListData?.forEach((r) => {
      r.userId && ids.add(r.userId);
      r.referenceIds?.forEach((id) => id && ids.add(id));
    });
    visibleIssues.forEach((i) => {
      i.reporterId && ids.add(i.reporterId);
      i.assigneeId && ids.add(i.assigneeId);
      i.cc?.forEach((c) => c.id && ids.add(c.id));
    });
    return Array.from(ids);
  }, [recentListData, visibleIssues]);

  const { getUserName } = useUserNames(userIds);

  // 통계: API 데이터 우선 (cms-test), 없으면 로컬 데이터
  const apiCounts = countsData ?? {
    inProgressCount: 0,
    myCount: 0,
    totalCount: 0,
    completedCount: 0,
    meetingCount: 0,
    asRequestCount: 0,
    asCompleteCount: 0,
  };
  const stats = {
    total:
      (apiCounts.myCount ?? 0) +
      apiCounts.inProgressCount +
      apiCounts.meetingCount +
      (apiCounts.asRequestCount ?? 0),
    pending: apiCounts.myCount ?? 0,
    inProgress: apiCounts.inProgressCount,
    meeting: apiCounts.meetingCount,
    resolved: apiCounts.completedCount,
    asRequest: apiCounts.asRequestCount ?? 0,
    asComplete: apiCounts.asCompleteCount ?? 0,
  };

  // 이슈 종합 카운트 로깅 (디버깅용)
  useEffect(() => {
    if (isDev && countsData != null) {
      console.log('[Dashboard] 이슈 종합 카운트', {
        apiCounts: { ...apiCounts },
        stats: { total: stats.total, pending: stats.pending, inProgress: stats.inProgress, meeting: stats.meeting, resolved: stats.resolved },
      });
    }
  }, [isDev, countsData, apiCounts.totalCount, apiCounts.myCount, apiCounts.inProgressCount, apiCounts.meetingCount, apiCounts.completedCount, apiCounts.asRequestCount, apiCounts.asCompleteCount]);

  // 최근 이슈: 이슈 목록 API에서 내가 볼 수 있는 이슈만 필터 후 최근 4건
  const recentIssues = useMemo(() => {
    if (recentListData?.length) {
      const filtered = recentListData
        .filter(canViewRecentIssue)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 4);
      return filtered.map((r) => ({
        id: String(r.issueSid),
        issueSid: r.issueSid,
        title: r.title,
        statusCode: r.statusCode,
        status: statusCodeToStatus(r.statusCode),
        userId: r.userId,
        reporterName: getUserName(r.userId) || r.userId,
        createdAt: r.createdAt,
        description: '',
        priority: 'MEDIUM' as const,
      }));
    }
    return [...visibleIssues]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 4);
  }, [recentListData, visibleIssues, getUserName, user]);

  // 주간 회의 예정 안건: /api/issues/meetings API 데이터 사용
  const upcomingMeetings = meetingData?.length
    ? meetingData.map((m) => ({
        id: String(m.issueSid),
        issueId: String(m.issueSid),
        issueTitle: m.title,
        status: 'pending' as const,
        meetingDate: m.meetingDate ?? m.createdAt ?? new Date().toISOString(),
      }))
    : [];

  // 내가 제기한 이슈: API 우선(1건), 없으면 로컬
  const userReportedIssues = raiseData && raiseData.issueSid != null
    ? [{
        id: String(raiseData.issueSid),
        title: raiseData.title,
        createdAt: raiseData.createdAt,
        status: statusCodeToStatus(raiseData.statusCode),
      }]
    : user ? issues.filter(i => 
        i.reporterId === user.id &&
        i.status !== IssueStatus.RESOLVED &&
        i.status !== IssueStatus.AS_COMPLETE
      ).slice(0, 5) : [];

  // 내가 참조된 이슈: API 우선, 없으면 로컬
  const userAssignedIssues = myIssueData?.length
    ? myIssueData.map((m) => ({
        id: String(m.issueSid),
        title: m.title,
        createdAt: m.createdAt,
        status: statusCodeToStatus(m.statusCode),
      }))
    : user ? issues.filter(i => 
        i.cc?.some(ccUser => ccUser.id === user.id) &&
        i.status !== IssueStatus.RESOLVED &&
        i.status !== IssueStatus.AS_COMPLETE
      ).slice(0, 5) : [];

  // 대시보드 이슈 리스트 로깅 (DEV) - API 응답 변경 시 최종 매핑 결과 출력
  useEffect(() => {
    if (isDev && user && (countsData ?? recentListData ?? myIssueData ?? raiseData ?? meetingData)) {
      console.log('[Dashboard] 이슈 리스트 매핑 결과:', {
        recentIssues: { count: recentIssues.length, source: recentListData?.length ? 'API(권한필터)' : '로컬', items: recentIssues },
        userAssignedIssues: { count: userAssignedIssues.length, source: myIssueData?.length ? 'API' : '로컬', items: userAssignedIssues },
        userReportedIssues: { count: userReportedIssues.length, source: raiseData ? 'API' : '로컬', items: userReportedIssues },
        upcomingMeetings: { count: upcomingMeetings.length, source: meetingData?.length ? 'API' : '로컬', items: upcomingMeetings },
      });
    }
  }, [isDev, user, countsData, recentListData, myIssueData, raiseData, meetingData, recentIssues, userAssignedIssues, userReportedIssues, upcomingMeetings]);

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
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  /** 내가 참조된 이슈 카드 배경색 (상태별) */
  const getStatusCardBg = (status: IssueStatus) => {
    switch (status) {
      case IssueStatus.PENDING:
        return 'bg-gray-50 border-gray-200 hover:bg-gray-100';
      case IssueStatus.IN_PROGRESS:
        return 'bg-blue-50 border-blue-200 hover:bg-blue-100';
      case IssueStatus.MEETING:
        return 'bg-purple-50 border-purple-200 hover:bg-purple-100';
      case IssueStatus.RESOLVED:
        return 'bg-green-50 border-green-200 hover:bg-green-100';
      case IssueStatus.AS_REQUEST:
        return 'bg-amber-50 border-amber-200 hover:bg-amber-100';
      case IssueStatus.AS_COMPLETE:
        return 'bg-teal-50 border-teal-200 hover:bg-teal-100';
      default:
        return 'bg-gray-50 border-gray-200 hover:bg-gray-100';
    }
  };

  const getStatusText = (status: IssueStatus | string | number) => getIssueStatusLabel(status);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'URGENT':
        return 'bg-red-500';
      case 'HIGH':
        return 'bg-orange-500';
      case 'MEDIUM':
        return 'bg-yellow-500';
      case 'LOW':
        return 'bg-green-500';
      default:
        return 'bg-gray-500';
    }
  };

  return (
    <motion.div
      className="p-4 max-h-[calc(100vh-4rem)] overflow-y-auto"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
    >
      <div className="w-full space-y-4">
        {/* 상단: 환영 메시지 + 통계 카드 */}
        <motion.div
          className="grid grid-cols-1 lg:grid-cols-6 gap-4"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.5 }}
        >
          {/* 환영 메시지 (축소) */}
          <motion.div
            className="lg:col-span-2 bg-gradient-to-r from-water-blue-600 to-water-teal-600 rounded-xl p-4 text-white shadow-lg"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3, duration: 0.4 }}
          >
            <div className="flex flex-col items-center justify-center w-full text-center space-y-2">
              <div className="flex items-center justify-center space-x-3 w-full">
                <div className="p-2 bg-white/20 rounded-lg">
                  <Droplets className="w-6 h-6" />
                </div>
              </div>
              <div className="w-full">
              <h2 className="text-lg font-bold">K-SMARTPIA</h2>
              <h2 className="text-lg font-bold">이슈 매니지먼트 시스템</h2>
              <p className="text-xs text-water-blue-100">K-SMARTPIA Issue Management System</p>
              </div>
            </div>
          </motion.div>

          {/* 통계 카드 (축소) */}
          <motion.div
            className="lg:col-span-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4, duration: 0.5 }}
          >
            <div 
              className="bg-white rounded-xl p-2 sm:p-4 shadow-sm border border-gray-100 hover:shadow-md transition-shadow cursor-pointer flex items-center justify-center min-h-[88px]"
              onClick={() => navigate('/issues')}
            >
              <div className="flex flex-col items-center justify-center">
                <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-water-blue-600 mb-1 sm:mb-2" />
                <p className="text-lg sm:text-2xl font-bold text-gray-800">
                  <CountUp end={stats.total} duration={3} />
                </p>
                <span className="text-[10px] sm:text-xs text-gray-500 text-center leading-tight">총 이슈</span>
              </div>
            </div>
            <div 
              className="bg-white rounded-xl p-2 sm:p-4 shadow-sm border border-gray-100 hover:shadow-md transition-shadow cursor-pointer flex items-center justify-center min-h-[88px]"
              onClick={() => navigate('/issues?status=PENDING')}
            >
              <div className="flex flex-col items-center justify-center">
                <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-600 mb-1 sm:mb-2" />
                <p className="text-lg sm:text-2xl font-bold text-gray-800">
                  <CountUp end={stats.pending} duration={3} />
                </p>
                <span className="text-[10px] sm:text-xs text-gray-500 text-center leading-tight">이슈 제기</span>
              </div>
            </div>
            <div 
              className="bg-white rounded-xl p-2 sm:p-4 shadow-sm border border-gray-100 hover:shadow-md transition-shadow cursor-pointer flex items-center justify-center min-h-[88px]"
              onClick={() => navigate('/issues?status=IN_PROGRESS')}
            >
              <div className="flex flex-col items-center justify-center">
                <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-blue-600 mb-1 sm:mb-2" />
                <p className="text-lg sm:text-2xl font-bold text-gray-800">
                  <CountUp end={stats.inProgress} duration={3} />
                </p>
                <span className="text-[10px] sm:text-xs text-gray-500 text-center leading-tight">처리중</span>
              </div>
            </div>
            <div 
              className="bg-white rounded-xl p-2 sm:p-4 shadow-sm border border-gray-100 hover:shadow-md transition-shadow cursor-pointer flex items-center justify-center min-h-[88px]"
              onClick={() => navigate('/meetings')}
            >
              <div className="flex flex-col items-center justify-center">
                <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-purple-600 mb-1 sm:mb-2" />
                <p className="text-lg sm:text-2xl font-bold text-gray-800">
                  <CountUp end={stats.meeting} duration={3} />
                </p>
                <span className="text-[10px] sm:text-xs text-gray-500 text-center leading-tight">회의 예정</span>
              </div>
            </div>
            <div 
              className="bg-white rounded-xl p-2 sm:p-4 shadow-sm border border-gray-100 hover:shadow-md transition-shadow cursor-pointer flex items-center justify-center min-h-[88px]"
              onClick={() => navigate('/issues?status=AS_REQUEST')}
            >
              <div className="flex flex-col items-center justify-center">
                <Wrench className="w-4 h-4 sm:w-5 sm:h-5 text-amber-600 mb-1 sm:mb-2" />
                <p className="text-lg sm:text-2xl font-bold text-gray-800">
                  <CountUp end={stats.asRequest} duration={3} />
                </p>
                <span className="text-[10px] sm:text-xs text-gray-500 text-center leading-tight">AS 요청</span>
                <span className="text-[9px] text-gray-400 text-center leading-tight mt-0.5">
                  완료 {stats.asComplete}건
                </span>
              </div>
            </div>
            <div 
              className="bg-white rounded-xl p-2 sm:p-4 shadow-sm border border-gray-100 hover:shadow-md transition-shadow cursor-pointer flex items-center justify-center min-h-[88px]"
              onClick={() => navigate('/internalizations')}
            >
              <div className="flex flex-col items-center justify-center">
                <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-green-600 mb-1 sm:mb-2" />
                <p className="text-lg sm:text-2xl font-bold text-gray-800">
                  <CountUp end={stats.resolved} duration={3} />
                </p>
                <span className="text-[10px] sm:text-xs text-gray-500 text-center leading-tight">완료된 이슈</span>
              </div>
            </div>
          </motion.div>
        </motion.div>

        {/* 주요 섹션: 3열 레이아웃 */}
        <motion.div
          className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.5 }}
        >
          {/* 왼쪽 열: 내가 참조된 이슈 + 내가 제기한 이슈 */}
          <div className="flex flex-col gap-4">
          {/* 내가 참조된 이슈 - 5건 고정 */}
          {user && (
            <div className="bg-white rounded-xl shadow-sm border-2 border-water-teal-200 flex flex-col">
              <div className="p-4 border-b border-gray-100 bg-water-teal-50">
                <div className="flex items-center space-x-2">
                  <CalendarIcon className="w-5 h-5 text-water-teal-600" />
                  <h3 className="text-lg font-semibold text-gray-800">최근 내가 참조된 이슈</h3>
                </div>
              </div>
              <div className="p-4">
                {userAssignedIssues.length > 0 ? (
                  <div className="space-y-2">
                    {userAssignedIssues.map(issue => (
                      <div
                        key={issue.id}
                        className={`flex items-center justify-between p-3 rounded-lg transition-colors border cursor-pointer ${getStatusCardBg(issue.status)}`}
                        onClick={() => {
                          setSelectedIssueId(issue.id);
                          setIsModalOpen(true);
                        }}
                      >
                        <div className="flex items-center space-x-2 flex-1 min-w-0">
                          <CalendarIcon className="w-4 h-4 text-water-teal-600 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-800 truncate">{issue.title}</p>
                            <p className="text-xs text-gray-500">
                              {format(new Date(issue.createdAt), 'yyyy-MM-dd', { locale: ko })}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full flex-shrink-0 border ${getStatusColor(issue.status)}`}
                        >
                          {getStatusText(issue.status)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <CalendarIcon className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                    <p className="text-gray-500 text-sm">참조된 이슈가 없습니다.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 내가 제기한 이슈 */}
          {user && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col">
              <div className="p-4 border-b border-gray-100">
                <div className="flex items-center space-x-2">
                  <FileText className="w-5 h- text-water-blue-600" />
                  <h3 className="text-lg font-semibold text-gray-800">내가 제기한 이슈</h3>
                </div>
              </div>
              <div className="p-4 flex-1 overflow-y-auto max-h-[300px]">
                {userReportedIssues.length > 0 ? (
                  <div className="space-y-2">
                    {userReportedIssues.map(issue => (
                      <div
                        key={issue.id}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
                        onClick={() => {
                          setSelectedIssueId(issue.id);
                          setIsModalOpen(true);
                        }}
                      >
                        <div className="flex items-center space-x-2 flex-1 min-w-0">
                          <FileText className="w-4 h-4 text-water-blue-600 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-800 truncate">{issue.title}</p>
                            <p className="text-xs text-gray-500">
                              {format(new Date(issue.createdAt), 'yyyy-MM-dd', { locale: ko })}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full flex-shrink-0 ${
                            issue.status === IssueStatus.PENDING
                              ? 'bg-yellow-100 text-yellow-800'
                              : issue.status === IssueStatus.IN_PROGRESS
                              ? 'bg-blue-100 text-blue-800'
                              : issue.status === IssueStatus.MEETING
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-green-100 text-green-800'
                          }`}
                        >
                          {getStatusText(issue.status)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6">
                    <FileText className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                    <p className="text-gray-500 text-sm">제기한 이슈가 없습니다.</p>
                  </div>
                )}
              </div>
            </div>
          )}
          </div>

          {/* 중앙 열: 최근 이슈 + 회의 안건 */}
          <div className="flex flex-col gap-4">
          {/* 최근 이슈 - 4건 고정 */}
          <div className="lg:col-span-1 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between flex-shrink-0">
              <h3 className="text-lg font-semibold text-gray-800">최근 이슈</h3>
              <button
                type="button"
                onClick={() => navigate('/issues')}
                className="text-xs text-gray-500 hover:text-water-blue-600 transition-colors"
              >
                전체 보기 →
              </button>
            </div>
            <div className="p-4">
              <div className="space-y-3">
                {recentIssues.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">최근 이슈가 없습니다.</p>
                ) : (
                  recentIssues.map((issue) => {
                  const isUrgent = issue.priority === 'URGENT' && issue.status !== IssueStatus.RESOLVED;
                  const status = issue.status;
                  return (
                    <div
                      key={issue.id}
                      className={`flex items-start space-x-3 p-3 rounded-lg transition-colors cursor-pointer ${
                        isUrgent
                          ? 'bg-red-50 border border-red-200 hover:bg-red-100'
                          : 'hover:bg-gray-50'
                      }`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedIssueId(issue.id);
                        setIsModalOpen(true);
                      }}
                    >
                      <div
                        className={`w-3 h-3 mt-1.5 rounded-full flex-shrink-0 ${getPriorityColor(issue.priority)} ${
                          isUrgent ? 'ring-2 ring-red-400' : ''
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center space-x-2 mb-1">
                          <h4 className="text-sm font-medium text-gray-800 truncate">
                            {issue.title}
                            {isUrgent && (
                              <span className="ml-2 px-1.5 py-0.5 text-xs font-bold bg-red-500 text-white rounded">
                                긴급
                              </span>
                            )}
                          </h4>
                          <span
                            className={`px-2 py-1 text-xs font-medium rounded-full border flex-shrink-0 ${getStatusColor(status)}`}
                          >
                            {getStatusText(status)}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 mb-1">
                          {issue.reporterName} • {format(new Date(issue.createdAt), 'yyyy.MM.dd HH:mm', { locale: ko })}
                        </p>
                        {issue.description && (
                          <p className="text-xs text-gray-600 line-clamp-1">{stripHtmlAndMarkdown(issue.description)}</p>
                        )}
                      </div>
                    </div>
                  );
                })
                )}
              </div>
            </div>
          </div>

          {/* 회의 안건 - 3건 고정 */}
          <div 
            className="bg-white rounded-xl shadow-sm border border-gray-100 cursor-pointer hover:shadow-md transition-shadow flex flex-col min-w-0"
            onClick={() => navigate('/meetings')}
          >
            <div className="p-4 border-b border-gray-100 flex items-center justify-between flex-shrink-0">
              <h3 className="text-lg font-semibold text-gray-800">회의 안건</h3>
              <span className="text-xs text-gray-500 hover:text-purple-600 transition-colors">전체 보기 →</span>
            </div>
            <div className="p-4 flex-1 min-w-0">
              {upcomingMeetings.length > 0 ? (
                <div className="grid grid-cols-3 gap-2 min-w-0">
                  {upcomingMeetings.map((agenda) => (
                    <div 
                      key={agenda.id} 
                      className="p-3 bg-purple-50 border border-purple-200 rounded-lg hover:bg-purple-100 transition-colors cursor-pointer min-w-0 overflow-hidden"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedIssueId(agenda.issueId);
                        setIsModalOpen(true);
                      }}
                    >
                      <p className="text-sm font-medium text-gray-800 mb-1 line-clamp-2 break-words">{agenda.issueTitle}</p>
                      <p className="text-xs text-gray-600 truncate">
                        {format(new Date(agenda.meetingDate), 'yyyy.MM.dd', { locale: ko })}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-500 text-center py-4">예정된 회의 안건이 없습니다.</p>
              )}
            </div>
          </div>
          </div>

          {/* 오른쪽: 캘린더 (빈 공간 채우도록 전체 높이 사용) */}
          <div className="lg:col-span-1 flex flex-col min-h-0">
            <Calendar issues={visibleIssues} user={user} />
          </div>
        </motion.div>
      </div>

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

export default Dashboard;
