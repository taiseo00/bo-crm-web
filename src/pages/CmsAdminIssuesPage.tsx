import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { ExternalLink } from 'lucide-react';
import { issuesApi, parseArray } from '../api';
import { useApp } from '../context/AppContext';
import { getIssueStatusLabel, statusCodeToStatus } from '../types';
import { useUserNames } from '../hooks/useUserNames';
import { stripHtmlAndMarkdown } from '../utils/stripContent';

type Row = {
  issueSid: number;
  title: string;
  shortDescription?: string;
  statusCode: number | string;
  priority: number;
  userId: string;
  referenceIds?: string[];
  createdAt: string;
  updatedAt?: string;
  reopen?: number | boolean;
};

const CmsAdminIssuesPage: React.FC = () => {
  const { setOpenIssueId } = useApp();

  const { data: listData, isLoading, isError } = useQuery({
    queryKey: ['issues', 'list', 'all', 'master'],
    queryFn: async () => {
      const res = await issuesApi.getAllList();
      return parseArray<Row>(res.data);
    },
    retry: false,
  });

  const userIds = useMemo(() => {
    const ids = new Set<string>();
    listData?.forEach((r) => {
      r.userId && ids.add(r.userId);
      r.referenceIds?.forEach((id) => id && ids.add(id));
    });
    return Array.from(ids);
  }, [listData]);

  const { getUserName } = useUserNames(userIds);

  const rows = useMemo(() => {
    if (!listData?.length) return [];
    return [...listData].sort((a, b) => {
      const ta = new Date(b.updatedAt ?? b.createdAt).getTime();
      const tb = new Date(a.updatedAt ?? a.createdAt).getTime();
      return ta - tb;
    });
  }, [listData]);

  if (isLoading) {
    return <p className="text-sm text-gray-500">전체 이슈를 불러오는 중…</p>;
  }
  if (isError) {
    return (
      <p className="text-sm text-red-600">
        전체 이슈를 불러오지 못했습니다. CMS 마스터 권한이 있는지 확인하세요.
      </p>
    );
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">전체 이슈</h2>
          <p className="text-xs text-gray-500 mt-1">등록자·참조자와 무관하게 시스템의 모든 이슈를 조회합니다.</p>
        </div>
        <span className="text-sm text-gray-600">총 {rows.length}건</span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="px-3 py-2 font-medium">ID</th>
              <th className="px-3 py-2 font-medium min-w-[200px]">제목</th>
              <th className="px-3 py-2 font-medium">상태</th>
              <th className="px-3 py-2 font-medium">등록자</th>
              <th className="px-3 py-2 font-medium">등록일</th>
              <th className="px-3 py-2 font-medium w-24">상세</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const st = statusCodeToStatus(row.statusCode);
              const label = getIssueStatusLabel(st);
              return (
                <tr key={row.issueSid} className="border-b border-gray-50 hover:bg-gray-50/80">
                  <td className="px-3 py-2 font-mono text-gray-700">{row.issueSid}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-gray-900 line-clamp-2">{row.title}</div>
                    {row.shortDescription && (
                      <div className="text-xs text-gray-500 line-clamp-1 mt-0.5">
                        {stripHtmlAndMarkdown(row.shortDescription)}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className="inline-flex px-2 py-0.5 rounded-md bg-gray-100 text-gray-800 text-xs">
                      {label}
                    </span>
                    {row.reopen ? (
                      <span className="ml-1 text-xs text-amber-700">재오픈</span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-gray-800">{getUserName(row.userId) || row.userId}</td>
                  <td className="px-3 py-2 text-gray-600 whitespace-nowrap">
                    {format(new Date(row.createdAt), 'yyyy.MM.dd HH:mm', { locale: ko })}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => setOpenIssueId(String(row.issueSid))}
                      className="inline-flex items-center gap-1 text-water-blue-600 hover:underline text-xs font-medium"
                    >
                      열기
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CmsAdminIssuesPage;
