import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, User, Mail, Building, Shield, Pencil, Lock } from 'lucide-react';
import ksisLogo from '../assets/ksislogo.svg';
import mailplugLogo from '../assets/mailpluglogo.png';
import { motion, AnimatePresence } from 'framer-motion';
import type { User as UserType } from '../types';
import { RankLabel } from '../types';
import { useApp } from '../context/AppContext';
import EmailVerificationModal from './EmailVerificationModal';
import PasswordChangeModal from './PasswordChangeModal';

interface ProfileSlideModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserType | null;
  userStats: {
    reported: number;
    meeting: number;
    inProgress: number;
    resolved: number;
  } | null;
  onUpdateLinkedEmail: (userId: string, email: string) => void;
}

const ProfileSlideModal: React.FC<ProfileSlideModalProps> = ({
  isOpen,
  onClose,
  user: userProp,
  userStats,
  onUpdateLinkedEmail
}) => {
  const { updatePassword, user: contextUser } = useApp();
  // Context의 user를 우선 사용 — 이메일 연동 등 업데이트 시 즉시 반영
  const user = contextUser ?? userProp;
  const [showEmailVerificationModal, setShowEmailVerificationModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  const getRoleText = (role: string) => {
    switch (role) {
      case 'admin':
        return '관리자';
      case 'manager':
        return '매니저';
      case 'user':
        return '사용자';
      default:
        return role;
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'admin':
        return 'bg-purple-100 text-purple-800';
      case 'manager':
        return 'bg-blue-100 text-blue-800';
      case 'user':
        return 'bg-green-100 text-green-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (!user) return null;

  /** 프로필 사이드바에서도 최고관리자(총괄) 역할 뱃지는 표시하지 않음 */
  const profileRoleLabel =
    user.role === 'super_admin'
      ? ''
      : (user.roleDisplay ?? getRoleText(user.role));

  return (
    <>
      {createPortal(
        <AnimatePresence>
          {isOpen && (
            <>
              {/* 오버레이 */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 bg-black/20 z-[9998]"
                onClick={onClose}
              />

              {/* 슬라이드 모달 */}
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="fixed right-0 top-0 h-full w-full max-w-md bg-white shadow-2xl z-[9999] flex flex-col overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
              {/* 헤더 */}
              <div className="px-6 py-4 border-b border-gray-200 bg-gradient-to-r from-water-blue-600 to-water-teal-600 text-white">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center text-xl font-bold overflow-hidden">
                      {user.name.charAt(0)}
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold">{user.name}</h2>
                      <p className="text-sm text-white/80">{user.username}</p>
                    </div>
                  </div>
                  <button
                    onClick={onClose}
                    className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                {(profileRoleLabel || user.isMaster) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {profileRoleLabel ? (
                      <span
                        className={`inline-block px-3 py-1 text-xs font-medium rounded-full ${getRoleColor(user.role)}`}
                      >
                        {profileRoleLabel}
                      </span>
                    ) : null}
                    {user.isMaster && (
                      <span className="inline-block px-3 py-1 text-xs font-medium rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                        CMS 마스터
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* 상세 정보 */}
              <div className="p-6 border-b border-gray-200">
                <h4 className="text-sm font-semibold text-gray-800 mb-4">상세 정보</h4>
                <div className="space-y-3">
                  <div className="flex items-center space-x-3">
                    <User className="w-5 h-5 text-water-blue-600 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-gray-500">이름</p>
                      <p className="text-sm font-medium text-gray-800 truncate">{user.name}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <Mail className="w-5 h-5 text-water-blue-600 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-gray-500">이메일</p>
                      <p className="text-sm font-medium text-gray-800 truncate">
                        {user.linkedEmail ?? user.email}
                      </p>
                    </div>
                    <button
                      onClick={() => setShowEmailVerificationModal(true)}
                      className="flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium text-water-blue-600 border border-water-blue-300 bg-water-blue-50 hover:bg-water-blue-100 rounded-lg transition-colors flex-shrink-0"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>이메일 변경하기</span>
                    </button>
                  </div>
                  <div className="flex items-center space-x-3">
                    <Building className="w-5 h-5 text-water-blue-600 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-gray-500">부서</p>
                      <p className="text-sm font-medium text-gray-800 truncate">{user.department}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <Shield className="w-5 h-5 text-water-blue-600 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-gray-500">직급</p>
                      <p className="text-sm font-medium text-gray-800">{user.position ?? RankLabel[user.rank]}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 활동 통계 */}
              {userStats && (
                <div className="p-6 border-b border-gray-200">
                  <h4 className="text-sm font-semibold text-gray-800 mb-4">활동 통계</h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="text-center p-4 bg-water-blue-50 rounded-lg">
                      <p className="text-2xl font-bold text-water-blue-700">{userStats.reported}</p>
                      <p className="text-xs text-gray-500 mt-1">이슈 제기</p>
                    </div>
                    <div className="text-center p-4 bg-water-teal-50 rounded-lg">
                      <p className="text-2xl font-bold text-water-teal-700">{userStats.meeting}</p>
                      <p className="text-xs text-gray-500 mt-1">회의 예정</p>
                    </div>
                    <div className="text-center p-4 bg-yellow-50 rounded-lg">
                      <p className="text-2xl font-bold text-yellow-700">{userStats.inProgress}</p>
                      <p className="text-xs text-gray-500 mt-1">진행 중</p>
                    </div>
                    <div className="text-center p-4 bg-green-50 rounded-lg">
                      <p className="text-2xl font-bold text-green-700">{userStats.resolved}</p>
                      <p className="text-xs text-gray-500 mt-1">완료된 이슈</p>
                    </div>
                  </div>
                </div>
              )}

              {/* 비밀번호 변경 */}
              <div className="p-6 border-t border-gray-200">
                <h4 className="text-sm font-semibold text-gray-800 mb-3">비밀번호 변경</h4>
                <button
                  onClick={() => setShowPasswordModal(true)}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <Lock className="w-4 h-4" />
                  <span>비밀번호 변경</span>
                </button>
              </div>

              {/* 연관 사이트 */}
              <div className="p-6 border-t border-gray-200">
                <h4 className="text-sm font-semibold text-gray-800 mb-3">연관 사이트</h4>
                <div className="flex gap-2 justify-center">
                <a
                  href="http://main.ksmartpia.kr:3001/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-16 h-16 flex flex-col items-center justify-center gap-0.5 p-1.5 border border-water-blue-100 text-water-blue-700 bg-water-blue-50 rounded-lg hover:bg-water-blue-100 transition-colors shrink-0"
                >
                  <img src={ksisLogo} alt="KSIS" className="w-5 h-5 object-contain" />
                  <span className="text-[10px] font-medium leading-tight">KSIS</span>
                </a>
                <a
                  href="https://gw.mailplug.com/mail"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-16 h-16 flex flex-col items-center justify-center gap-0.5 p-1.5 border border-orange-100 text-orange-700 bg-orange-50 rounded-lg hover:bg-orange-100 transition-colors shrink-0"
                >
                  <img src={mailplugLogo} alt="Mailplug" className="w-5 h-5 object-contain" />
                  <span className="text-[10px] font-medium leading-tight">메일플러그</span>
                </a>
                </div>
              </div>
            </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* 이메일 변경 모달 */}
      {user && (
        <EmailVerificationModal
          isOpen={showEmailVerificationModal}
          onClose={() => setShowEmailVerificationModal(false)}
          currentEmail={user.linkedEmail ?? user.email}
          onSubmit={async (email: string) => {
            await onUpdateLinkedEmail(user.id, email);
          }}
        />
      )}

      {/* 비밀번호 변경 모달 */}
      {user && (
        <PasswordChangeModal
          isOpen={showPasswordModal}
          onClose={() => setShowPasswordModal(false)}
          userId={user.id}
          onSubmit={updatePassword}
        />
      )}
    </>
  );
};

export default ProfileSlideModal;

