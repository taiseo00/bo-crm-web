import React from 'react';
import { useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Server, KeyRound, RefreshCw } from 'lucide-react';
import { cmsMasterPing, type CmsUserMeResponse } from '../api';

type OutletCtx = {
  me: CmsUserMeResponse;
  refetchMe: () => void;
  isFetchingMe: boolean;
};

const CmsAdminOverview: React.FC = () => {
  const { me, refetchMe, isFetchingMe } = useOutletContext<OutletCtx>();

  const { data: ping, refetch: refetchPing, isFetching: pingFetching } = useQuery({
    queryKey: ['cms', 'master', 'ping'],
    queryFn: () => cmsMasterPing(),
    enabled: !!me?.master,
    retry: false,
  });

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 text-water-blue-800 font-semibold mb-3">
            <Server className="w-5 h-5" />
            백엔드 연결
          </div>
          <p className="text-sm text-gray-600 mb-4">
            마스터 API <code className="text-xs bg-gray-100 px-1 rounded">GET /api/master/ping</code> 호출 결과입니다.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => refetchPing()}
              disabled={pingFetching}
              className="inline-flex items-center gap-2 text-sm px-4 py-2 rounded-lg bg-water-blue-600 text-white hover:bg-water-blue-700 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${pingFetching ? 'animate-spin' : ''}`} />
              다시 확인
            </button>
            {ping && (
              <span className="text-sm font-mono text-emerald-700 bg-emerald-50 px-3 py-1 rounded-lg">
                {JSON.stringify(ping)}
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 text-gray-800 font-semibold mb-3">
            <KeyRound className="w-5 h-5" />
            현재 세션
          </div>
          <button
            type="button"
            onClick={() => refetchMe()}
            disabled={isFetchingMe}
            className="mb-3 text-sm text-water-blue-600 hover:underline disabled:opacity-60"
          >
            프로필 다시 불러오기
          </button>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4 border-b border-gray-100 pb-2">
              <dt className="text-gray-500">userSid</dt>
              <dd className="font-mono text-gray-900">{me.userSid}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-gray-100 pb-2">
              <dt className="text-gray-500">loginId</dt>
              <dd className="font-mono text-gray-900 truncate">{me.loginId}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-gray-100 pb-2">
              <dt className="text-gray-500">마스터</dt>
              <dd className="text-amber-800 font-medium">{me.master ? '예' : '아니오'}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-gray-500">활성</dt>
              <dd>{me.active ? '예' : '아니오'}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50/80 p-6 text-sm text-amber-950">
        <p className="font-medium mb-2">운영 참고</p>
        <ul className="list-disc list-inside space-y-1 text-amber-900/90">
          <li>
            <strong>사용자</strong> 탭에서 CMS 등록 사용자 전체를 보고 마스터·활성 여부를 변경할 수 있습니다.
          </li>
          <li>
            <strong>전체 이슈</strong> 탭에서 시스템의 모든 이슈를 조회하고 상세를 열 수 있습니다.
          </li>
        </ul>
      </div>
    </div>
  );
};

export default CmsAdminOverview;
