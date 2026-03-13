import React, { useState } from 'react';
import { X, User, Mail, Building, Shield, Link2, Lock } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import type { User as UserType, IssueStatus } from '../types';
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
  user,
  userStats,
  onUpdateLinkedEmail
}) => {
  const { updatePassword } = useApp();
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

  return (
    <>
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
                {(user.roleDisplay ?? getRoleText(user.role)) && (
                <div className="mt-3">
                  <span
                    className={`inline-block px-3 py-1 text-xs font-medium rounded-full ${getRoleColor(user.role)}`}
                  >
                    {user.roleDisplay ?? getRoleText(user.role)}
                  </span>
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
                      <p className="text-sm font-medium text-gray-800 truncate">{user.email}</p>
                    </div>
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

              {/* 이메일 연동 섹션 */}
              <div className="p-6">
                <h4 className="text-sm font-semibold text-gray-800 mb-3">이메일 연동</h4>
                <div className="space-y-3">
                  {user.linkedEmail ? (
                    <div className="flex items-center justify-between p-3 bg-water-blue-50 rounded-lg border border-water-blue-200">
                      <div className="flex items-center space-x-2 flex-1 min-w-0">
                        <Mail className="w-4 h-4 text-water-blue-600 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-gray-500">연동된 이메일</p>
                          <p className="text-sm font-medium text-gray-800 truncate">{user.linkedEmail}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => setShowEmailVerificationModal(true)}
                        className="px-3 py-1.5 text-xs text-water-blue-600 hover:bg-water-blue-100 rounded-lg transition-colors flex items-center space-x-1"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>변경</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setShowEmailVerificationModal(true)}
                      className="w-full flex items-center justify-center space-x-2 px-4 py-3 bg-water-blue-600 text-white rounded-lg hover:bg-water-blue-700 transition-colors"
                    >
                      <Mail className="w-4 h-4" />
                      <span>이메일 연동하기</span>
                    </button>
                  )}
                </div>
              </div>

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
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* 이메일 인증 모달 */}
      {user && (
        <EmailVerificationModal
          isOpen={showEmailVerificationModal}
          onClose={() => setShowEmailVerificationModal(false)}
          currentEmail={user.linkedEmail}
          onSendVerificationEmail={async (email: string) => {
            await onUpdateLinkedEmail(user.id, email);
          }}
          onVerify={async (email: string, verificationCode: string) => {
            // TODO: 백엔드 API 호출 - 인증 코드 검증
            await new Promise(resolve => setTimeout(resolve, 1000));
            // [임시] 코드 입력 비활성화 시 '000000'으로 호출됨
            const isValid = verificationCode.length === 6;
            if (isValid) {
              try {
                await onUpdateLinkedEmail(user.id, email);
                return true;
              } catch {
                return false;
              }
            }
            return false;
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

