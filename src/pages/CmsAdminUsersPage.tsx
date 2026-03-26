import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { X } from 'lucide-react';
import {
  cmsMasterListUsers,
  cmsMasterSetUserActive,
  cmsMasterSetUserMaster,
  type AppUserListRow,
  type CmsUserMeResponse,
} from '../api';

type OutletCtx = {
  me: CmsUserMeResponse;
  refetchMe: () => void;
  isFetchingMe: boolean;
};

type PendingConfirm =
  | null
  | { kind: 'master'; row: AppUserListRow; nextMaster: boolean }
  | { kind: 'active'; row: AppUserListRow; nextActive: boolean };

function formatDt(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return format(new Date(iso), 'yyyy.MM.dd HH:mm', { locale: ko });
  } catch {
    return iso;
  }
}

/** 슬라이드형 ON/OFF 스위치 — 클릭 시 상위에서 확인 모달 후 API */
function OnOffSwitch(props: {
  /** 켜짐 여부 */
  on: boolean;
  /** 클릭 시 반대 상태로 바꾸려 할 때 (모달 열기) */
  onFlip: () => void;
  disabled?: boolean;
  pending?: boolean;
}) {
  const { on, onFlip, disabled, pending } = props;
  const busy = !!(disabled || pending);

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={on ? '켜짐' : '꺼짐'}
        disabled={busy}
        onClick={onFlip}
        className={`
          relative inline-flex h-7 w-[2.75rem] shrink-0 cursor-pointer items-center rounded-full p-0.5
          transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-water-blue-500 focus-visible:ring-offset-2
          ${on ? 'bg-water-blue-600' : 'bg-gray-300'}
          ${busy ? 'cursor-not-allowed opacity-50' : 'hover:opacity-95'}
        `}
      >
        <span
          className={`
            pointer-events-none block h-6 w-6 rounded-full bg-white shadow-md ring-1 ring-black/5
            transition-transform duration-200 ease-in-out
            ${on ? 'translate-x-[1.15rem]' : 'translate-x-0'}
          `}
        />
      </button>
      <span className={`text-[11px] font-semibold tabular-nums tracking-wide ${on ? 'text-water-blue-700' : 'text-gray-400'}`}>
        {on ? 'ON' : 'OFF'}
      </span>
    </div>
  );
}

const CmsAdminUsersPage: React.FC = () => {
  const { me } = useOutletContext<OutletCtx>();
  const queryClient = useQueryClient();
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);

  const { data: rows, isLoading, isError } = useQuery({
    queryKey: ['cms', 'master', 'users'],
    queryFn: () => cmsMasterListUsers(),
    retry: false,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['cms', 'master', 'users'] });
    queryClient.invalidateQueries({ queryKey: ['cms', 'me'] });
  };

  const masterMut = useMutation({
    mutationFn: ({ userSid, master }: { userSid: number; master: boolean }) =>
      cmsMasterSetUserMaster(userSid, master),
    onSuccess: () => {
      invalidate();
      setPendingConfirm(null);
    },
  });

  const activeMut = useMutation({
    mutationFn: ({ userSid, active }: { userSid: number; active: boolean }) =>
      cmsMasterSetUserActive(userSid, active),
    onSuccess: () => {
      invalidate();
      setPendingConfirm(null);
    },
  });

  const requestMasterChange = (row: AppUserListRow, nextMaster: boolean) => {
    if (nextMaster === row.master) return;
    if (!row.active && nextMaster) return;
    if (row.userSid === me.userSid && row.master && !nextMaster) return;
    setPendingConfirm({ kind: 'master', row, nextMaster });
  };

  const requestActiveChange = (row: AppUserListRow, nextActive: boolean) => {
    if (nextActive === row.active) return;
    if (row.userSid === me.userSid && row.active && !nextActive) return;
    setPendingConfirm({ kind: 'active', row, nextActive });
  };

  const handleConfirm = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.kind === 'master') {
      masterMut.mutate({ userSid: pendingConfirm.row.userSid, master: pendingConfirm.nextMaster });
    } else {
      activeMut.mutate({ userSid: pendingConfirm.row.userSid, active: pendingConfirm.nextActive });
    }
  };

  const mutating = masterMut.isPending || activeMut.isPending;

  if (isLoading) {
    return <p className="text-sm text-gray-500">사용자 목록을 불러오는 중…</p>;
  }
  if (isError) {
    return <p className="text-sm text-red-600">목록을 불러오지 못했습니다. 마스터 권한과 네트워크를 확인하세요.</p>;
  }

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
        <h2 className="text-lg font-semibold text-gray-900">CMS 등록 사용자</h2>
        <p className="text-xs text-gray-500 mt-1">SSCM 동기화 후 app_user에 등록된 계정입니다.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-100">
              <th className="px-3 py-2 font-medium">userSid</th>
              <th className="px-3 py-2 font-medium">로그인 ID</th>
              <th className="px-3 py-2 font-medium">이름</th>
              <th className="px-3 py-2 font-medium">이메일</th>
              <th className="px-3 py-2 font-medium">마스터 권한</th>
              <th className="px-3 py-2 font-medium">계정 활성</th>
              <th className="px-3 py-2 font-medium whitespace-nowrap">최근 로그인</th>
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((row) => (
              <tr key={row.userSid} className="border-b border-gray-50 hover:bg-gray-50/80">
                <td className="px-3 py-2 font-mono text-gray-800">{row.userSid}</td>
                <td className="px-3 py-2 font-mono text-gray-900">{row.loginId}</td>
                <td className="px-3 py-2">{row.name}</td>
                <td className="px-3 py-2 max-w-[200px] truncate" title={row.email}>
                  {row.email || '—'}
                </td>
                <td className="px-3 py-2">
                  <OnOffSwitch
                    on={row.master}
                    pending={mutating}
                    disabled={!row.active || (row.userSid === me.userSid && row.master)}
                    onFlip={() => requestMasterChange(row, !row.master)}
                  />
                </td>
                <td className="px-3 py-2">
                  <OnOffSwitch
                    on={row.active}
                    pending={mutating}
                    disabled={row.userSid === me.userSid && row.active}
                    onFlip={() => requestActiveChange(row, !row.active)}
                  />
                </td>
                <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{formatDt(row.lastLoginAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !mutating) setPendingConfirm(null);
          }}
        >
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 relative">
            <button
              type="button"
              className="absolute top-4 right-4 p-1 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              onClick={() => !mutating && setPendingConfirm(null)}
              aria-label="닫기"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-semibold text-gray-900 pr-8 mb-2">변경 확인</h3>
            {pendingConfirm.kind === 'master' ? (
              <p className="text-sm text-gray-600 leading-relaxed">
                <span className="font-mono font-medium text-gray-900">{pendingConfirm.row.loginId}</span>
                {pendingConfirm.nextMaster ? (
                  <> 님에게 <strong className="text-amber-800">
                    마스터 권한</strong>을 부여하시겠습니까?
                    <br />
                    <span className="text-xs text-gray-500">
                      마스터 권한을 부여하면 해당 사용자는 모든 권한을 가집니다.
                    </span>
                    </>
                ) : (
                  <> 님의 <strong className="text-gray-800">
                    마스터 권한</strong>을 해제하시겠습니까?
                    <br />
                    <span className="text-xs text-gray-500">
                      마스터 권한을 해제하면 해당 사용자는 관리 권한을 잃습니다.
                    </span>
                    </>
                )}
              </p>
            ) : (
              <p className="text-sm text-gray-600 leading-relaxed">
                <span className="font-mono font-medium text-gray-900">{pendingConfirm.row.loginId}</span>
                {pendingConfirm.nextActive ? (
                  <> 계정을 <strong className="text-emerald-800">활성</strong> 상태로 바꾸시겠습니까?</>
                ) : (
                  <> 계정을 <strong className="text-red-800">비활성</strong>으로 바꾸시겠습니까?
                  <br />
                    <span className="text-xs text-gray-500">
                      계정을 비활성 상태로 바꾸면 해당 사용자는 로그인이 제한됩니다.
                    </span>
                 </>
                )}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                disabled={mutating}
                className="px-4 py-2 rounded-lg text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 disabled:opacity-50"
                onClick={() => setPendingConfirm(null)}
              >
                취소
              </button>
              <button
                type="button"
                disabled={mutating}
                className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-water-blue-600 hover:bg-water-blue-700 disabled:opacity-50"
                onClick={handleConfirm}
              >
                {mutating ? '처리 중…' : '확인'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CmsAdminUsersPage;
