import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { useApp } from '../context/AppContext';
import { cmsFetchMeSafe, type CmsUserMeResponse } from '../api/cmsUsers';

export function useCmsMasterGuard(): {
  user: ReturnType<typeof useApp>['user'];
  me: CmsUserMeResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  isFetching: boolean;
} {
  const { user } = useApp();
  const navigate = useNavigate();

  const { data: me, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['cms', 'me', 'admin-guard'],
    queryFn: () => cmsFetchMeSafe(),
    enabled: !!user && !!localStorage.getItem('token'),
    retry: false,
  });

  useEffect(() => {
    if (isLoading) return;
    if (isError || (me && !me.master)) {
      toast.warning(
        isError ? 'CMS 프로필을 불러올 수 없습니다. 동기화 후 다시 시도하세요.' : 'CMS 마스터만 접근할 수 있습니다.'
      );
      navigate('/dashboard', { replace: true });
    }
  }, [isLoading, isError, me, navigate]);

  return { user, me, isLoading, isError, refetch, isFetching };
}
