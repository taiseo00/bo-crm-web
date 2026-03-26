import React from 'react';
import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { RefreshCw, Shield, LayoutGrid, Users, ListTree } from 'lucide-react';
import { useCmsMasterGuard } from '../hooks/useCmsMasterGuard';

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
    isActive ? 'bg-water-blue-600 text-white shadow' : 'text-gray-600 hover:bg-gray-100'
  }`;

const CmsAdminLayout: React.FC = () => {
  const { user, me, isLoading, isError, refetch, isFetching } = useCmsMasterGuard();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-10 flex flex-col items-center justify-center min-h-[40vh] text-gray-500">
        <RefreshCw className="w-10 h-10 animate-spin text-water-blue-600 mb-4" />
        <p className="text-sm">권한을 확인하는 중입니다…</p>
      </div>
    );
  }

  if (isError || !me?.master) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-10 text-center text-gray-500 text-sm">
        이동 중…
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 pb-16">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-amber-100 text-amber-800">
            <Shield className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">CMS 관리</h1>
            <p className="text-sm text-gray-600 mt-1">CMS 마스터 전용 영역입니다.</p>
          </div>
        </div>
        {isFetching && (
          <span className="text-xs text-gray-400 flex items-center gap-1">
            <RefreshCw className="w-3 h-3 animate-spin" /> 동기화 중…
          </span>
        )}
      </div>

      <nav className="flex flex-wrap gap-2 mb-8 border-b border-gray-200 pb-4">
        <NavLink to="/admin/cms" end className={tabClass}>
          <LayoutGrid className="w-4 h-4" />
          개요
        </NavLink>
        <NavLink to="/admin/cms/users" className={tabClass}>
          <Users className="w-4 h-4" />
          사용자
        </NavLink>
        <NavLink to="/admin/cms/issues" className={tabClass}>
          <ListTree className="w-4 h-4" />
          전체 이슈
        </NavLink>
      </nav>

      <Outlet context={{ me, refetchMe: refetch, isFetchingMe: isFetching }} />
    </div>
  );
};

export default CmsAdminLayout;
