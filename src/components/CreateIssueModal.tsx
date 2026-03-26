import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { useApp } from '../context/AppContext';
import { issuesApi, parseArray } from '../api';
import { invalidateOnStatusChange } from '../query/invalidateDashboard';
import { IssueStatus, Priority, Rank, StatusCode, statusCodeToStatus, type Issue } from '../types';
import { useUserNames } from '../hooks/useUserNames';

interface CategoryItem {
  code: number;
  name: string;
}
import { Save, X, Upload, Link as LinkIcon, Paperclip, File, Loader2 } from 'lucide-react';
import { AssigneeAssignment } from './AssigneeAssignment';
import RelatedIssuesModal from './RelatedIssuesModal';
import EditorWithFallback from './EditorWithFallback';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  VisuallyHidden,
} from './ui/dialog';

interface CreateIssueModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** true면 참조자 배정 UI·API 제외 */
  hideReferenceAssign?: boolean;
  /** true면 연관 이슈 링크 UI·API 제외 */
  hideRelatedIssues?: boolean;
  /** page: 전체 페이지로 표시(모달 아님) */
  variant?: 'modal' | 'page';
  /** variant=page일 때 상단 제목(미지정 시 "새 이슈 등록") */
  customTitle?: string;
  customSubtitle?: string;
  /** 등록 API referenceIds에 항상 포함(참조자 고정). id는 로그인 userId(예: gusals072) */
  fixedReferences?: Array<{ id: string; name: string }>;
  /** 생략 시 일반 이슈 제기(0). AS 페이지에서는 StatusCode.AS_REQUEST(21) */
  initialStatusCode?: number;
  /** 비로그인 전용: `issues/register/guest` 호출, 신고자 정보 입력 */
  guestMode?: boolean;
  /** 비로그인 등록 성공 시 (폼 리마운트 등) */
  onGuestSuccess?: () => void;
  /** 제목 왼쪽에 표시할 로고 (예: AS 페이지) */
  titleLogoSrc?: string;
  titleLogoAlt?: string;
  /** true면 본문 에디터에서 이미지 삽입 버튼만 숨김 (첨부 파일 UI는 유지). AS 페이지 전용 등 */
  hideBodyImageButton?: boolean;
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

/** 숫자만 추출해 `000-0000-0000` 형태로 표시 (최대 11자리) */
function formatKoreanMobileInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
}

const priorityToCode = (p: Priority): number => {
  const map = {
    [Priority.LOW]: 0,
    [Priority.MEDIUM]: 1,
    [Priority.HIGH]: 2,
    [Priority.URGENT]: 3,
  } as Record<Priority, number>;
  return map[p] ?? 1;
};

const priorityCodeToPriority = (code: number): Priority => {
  const map: Record<number, Priority> = { 0: Priority.LOW, 1: Priority.MEDIUM, 2: Priority.HIGH, 3: Priority.URGENT };
  return map[code] ?? Priority.MEDIUM;
};

const CreateIssueModal: React.FC<CreateIssueModalProps> = ({
  isOpen,
  onClose,
  hideReferenceAssign = false,
  hideRelatedIssues = false,
  variant = 'modal',
  customTitle,
  customSubtitle,
  fixedReferences,
  initialStatusCode,
  guestMode = false,
  onGuestSuccess,
  titleLogoSrc,
  titleLogoAlt = 'KSMARTPIA',
  hideBodyImageButton = false,
}) => {
  const { user, addIssue } = useApp();
  const queryClient = useQueryClient();
  const isClosingBySubmitRef = useRef(false);

  const [editorHeight, setEditorHeight] = useState('480px');
  const isPage = variant === 'page';

  useEffect(() => {
    if (isOpen) {
      if (isPage) {
        setEditorHeight(window.innerWidth < 768 ? '200px' : '300px');
      } else {
        setEditorHeight(window.innerWidth < 768 ? '280px' : '480px');
      }
    }
  }, [isOpen, isPage]);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    priority: Priority.MEDIUM,
    category: ''
  });

  const [attachments, setAttachments] = useState<File[]>([]);
  const [errors, setErrors] = useState<{
    title?: string;
    description?: string;
    category?: string;
    attachments?: string;
    reporterName?: string;
    reporterContact?: string;
  }>({});
  const [guestInfo, setGuestInfo] = useState({ name: '', phone: '', email: '' });
  const [selectedCC, setSelectedCC] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedRelatedIssues, setSelectedRelatedIssues] = useState<string[]>([]);
  const [isAssigneeModalOpen, setIsAssigneeModalOpen] = useState(false);
  const [isRelatedIssuesModalOpen, setIsRelatedIssuesModalOpen] = useState(false);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const filePickerOpenRef = useRef(false);

  const processFiles = (files: FileList | File[]) => {
    const arr = Array.from(files);
    const oversized = arr.filter((f) => f.size > MAX_FILE_SIZE_BYTES);
    if (oversized.length > 0) {
      setErrors((prev) => ({
        ...prev,
        attachments: `파일당 최대 10MB까지 업로드 가능합니다. (초과: ${oversized.map((f) => f.name).join(', ')})`,
      }));
      return;
    }
    setErrors((prev) => ({ ...prev, attachments: undefined }));
    setAttachments((prev) => [...prev, ...arr]);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) processFiles(e.dataTransfer.files);
  };

  // API: 이슈 목록 (연관 이슈 선택 UI용 — 숨김 시 호출 안 함)
  const { data: listData } = useQuery({
    queryKey: ['issues', 'list', 'create-modal'],
    queryFn: async () => {
      const res = await issuesApi.getList();
      return parseArray<{ issueSid: number; title: string; shortDescription?: string; statusCode: number | string; priority: number; userId: string; referenceIds?: string[]; createdAt: string; reopen?: boolean }>(res.data);
    },
    enabled: isOpen && (!!user || guestMode) && !hideRelatedIssues,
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

  const issues = useMemo(() => {
    if (!listData?.length) return [];
    return listData.map((r) => ({
      id: String(r.issueSid),
      title: r.title,
      description: r.shortDescription ?? '',
      status: statusCodeToStatus(r.statusCode),
      priority: priorityCodeToPriority(r.priority),
      reporterId: r.userId,
      reporterName: getUserName(r.userId) || r.userId,
      cc: (r.referenceIds ?? []).map((id) => ({ id, name: getUserName(id) || id })),
      readLevel: 'SAWON' as const,
      createdAt: new Date(r.createdAt),
      updatedAt: new Date(r.createdAt),
      reopened: !!r.reopen,
      category: '',
    })) as Issue[];
  }, [listData, getUserName]);

  // 모달이 열릴 때 API에서 카테고리 조회
  useEffect(() => {
    if (isOpen) {
      issuesApi.getCategories()
        .then((res) => {
          const data = parseArray<{ code: number; name: string }>(res?.data ?? []);
          setCategories(data);
        })
        .catch(() => setCategories([]));
    }
  }, [isOpen]);

  // 모달이 닫힐 때 폼 초기화
  useEffect(() => {
    if (!isOpen) {
      setFormData({
        title: '',
        description: '',
        priority: Priority.MEDIUM,
        category: ''
      });
      setAttachments([]);
      setErrors({});
      setSelectedCC([]);
      setSelectedRelatedIssues([]);
      setIsAssigneeModalOpen(false);
      setIsRelatedIssuesModalOpen(false);
      setIsSubmitting(false);
      setGuestInfo({ name: '', phone: '', email: '' });
    }
  }, [isOpen]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    // 에러 초기화
    if (errors[name as keyof typeof errors]) {
      setErrors(prev => ({ ...prev, [name]: undefined }));
    }
  };

  const validateForm = () => {
    const newErrors: typeof errors = {};

    if (!formData.title.trim()) {
      newErrors.title = '제목을 입력해주세요.';
    }
    if (!formData.description.trim()) {
      newErrors.description = '설명을 입력해주세요.';
    }
    if (!formData.category) {
      newErrors.category = '카테고리를 선택해주세요.';
    }
    if (guestMode) {
      if (!guestInfo.name.trim()) {
        newErrors.reporterName = '이름을 입력해주세요.';
      }
      if (!guestInfo.phone.trim() && !guestInfo.email.trim()) {
        newErrors.reporterContact = '연락처(전화 또는 이메일) 중 하나 이상을 입력해주세요.';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    if (!guestMode && !user) return;

    setIsSubmitting(true);
    try {
      if (guestMode) {
        const refMerged = [
          ...(fixedReferences?.map((r) => r.id) ?? []),
          ...(!hideReferenceAssign ? selectedCC.map((c) => c.id) : []),
        ];
        const refDeduped = [...new Set(refMerged)];
        await issuesApi.registerGuest(
          {
            title: formData.title,
            content: formData.description,
            category: formData.category ? Number(formData.category) : (categories[0]?.code ?? 0),
            priority: priorityToCode(formData.priority),
            reporterName: guestInfo.name.trim(),
            reporterPhone: guestInfo.phone.trim() || undefined,
            reporterEmail: guestInfo.email.trim() || undefined,
            ...(initialStatusCode != null ? { statusCode: initialStatusCode } : {}),
            referenceIds: refDeduped.length > 0 ? refDeduped : undefined,
          },
          attachments.length > 0 ? attachments : undefined
        );
        toast.success(
          attachments.length > 0
            ? `접수되었습니다. (첨부 ${attachments.length}건)`
            : '접수되었습니다. 담당자가 확인 후 연락드립니다.'
        );
        isClosingBySubmitRef.current = true;
        onGuestSuccess?.();
        setIsSubmitting(false);
        return;
      }

      const referenceIdsMerged = [
        ...(fixedReferences?.map((r) => r.id) ?? []),
        ...(!hideReferenceAssign ? selectedCC.map((c) => c.id) : []),
      ];
      const referenceIdsDeduped = [...new Set(referenceIdsMerged)];

      const ccForLocal = (() => {
        const list = [...(fixedReferences ?? []), ...(!hideReferenceAssign ? selectedCC : [])];
        const seen = new Set<string>();
        return list.filter((c) => (seen.has(c.id) ? false : !!seen.add(c.id)));
      })();

      const res = await issuesApi.register(
        {
          title: formData.title,
          content: formData.description,
          category: formData.category ? Number(formData.category) : (categories[0]?.code ?? 0),
          priority: priorityToCode(formData.priority),
          ...(initialStatusCode != null ? { statusCode: initialStatusCode } : {}),
          referenceIds: referenceIdsDeduped.length > 0 ? referenceIdsDeduped : undefined,
          relatedIssueIds:
            !hideRelatedIssues && selectedRelatedIssues.length > 0 ? selectedRelatedIssues : undefined,
        },
        attachments.length > 0 ? attachments : undefined
      );
      const savedSid = (res?.data as { sid?: number })?.sid;
      toast.success(
        attachments.length > 0
          ? `이슈가 등록되었습니다. (첨부 파일 ${attachments.length}개 업로드됨)`
          : '이슈가 성공적으로 등록되었습니다.'
      );
      isClosingBySubmitRef.current = true;
      onClose(); // 즉시 모달 닫기
      await invalidateOnStatusChange(queryClient, savedSid != null ? String(savedSid) : undefined);
      if (savedSid != null) {
        addIssue(
          {
            ...formData,
            reporterId: user.id,
            reporterName: user.name || '',
            cc: ccForLocal,
            readLevel: Rank.SAWON,
            relatedIssues:
              !hideRelatedIssues && selectedRelatedIssues.length > 0 ? selectedRelatedIssues : undefined,
            ...(initialStatusCode === StatusCode.AS_REQUEST
              ? { initialStatus: IssueStatus.AS_REQUEST }
              : {}),
          },
          String(savedSid)
        );
      }
    } catch (err: unknown) {
      setIsSubmitting(false);
      const res = (err as { response?: { data?: Record<string, unknown> } })?.response?.data;
      const msg =
        (typeof res?.message === 'string' ? res.message : null) ??
        (typeof res?.error === 'string' ? res.error : null) ??
        '이슈 등록에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
    }
  };

  const handleCancel = () => {
    if (isClosingBySubmitRef.current) {
      isClosingBySubmitRef.current = false;
      onClose();
      return;
    }
    const hasGuestDraft =
      guestMode &&
      (guestInfo.name.trim() || guestInfo.phone.trim() || guestInfo.email.trim());
    if (formData.title || formData.description || hasGuestDraft) {
      setShowCancelConfirm(true);
    } else {
      onClose();
    }
  };

  const formBody = (
        <div
          className={
            isPage
              ? 'relative px-4 py-3 sm:px-6 sm:py-4 max-w-3xl mx-auto w-full'
              : 'relative p-4 md:p-6'
          }
        >
          {/* 등록 중일 때 모달 내용 위 반투명 오버레이 - 클릭 차단 피드백 */}
          {isSubmitting && (
            <div
              className="absolute inset-[-100px] z-10 bg-black/40 rounded-lg pointer-events-auto cursor-not-allowed"
              aria-hidden="true"
            />
          )}
          {/* 헤더 */}
          <div className={isPage ? 'mb-3 sm:mb-4' : 'mb-4 md:mb-6'}>
            <div className="flex items-center justify-between gap-3 min-w-0 w-full">
              <h2
                className={
                  isPage
                    ? 'text-lg sm:text-xl font-bold text-gray-800 min-w-0 pr-2'
                    : 'text-xl md:text-2xl font-bold text-gray-800 min-w-0 pr-2'
                }
              >
                {customTitle ?? '새 이슈 등록'}
              </h2>
              {titleLogoSrc ? (
                <img
                  src={titleLogoSrc}
                  alt={titleLogoAlt}
                  className="h-7 sm:h-8 w-auto max-w-[min(200px,45vw)] object-contain object-right shrink-0"
                />
              ) : null}
            </div>
            <p
              className={
                isPage
                  ? 'text-gray-500 text-xs sm:text-sm mt-0.5'
                  : 'text-gray-500 text-sm mt-0.5 hidden sm:block'
              }
            >
              {guestMode
                ? 'AS 요청을 접수합니다. 이름과 연락처(전화 또는 이메일)를 입력해 주세요.'
                : (customSubtitle ?? '새로운 이슈를 등록하고 관리하세요.')}
            </p>
          </div>

          {guestMode && (
            <div className="rounded-2xl border border-gray-200 bg-white p-4 mb-4 space-y-3 shadow-sm">
              <p className="text-xs sm:text-sm text-gray-800 font-medium">비로그인 접수</p>
              <div className="space-y-3">
                <div>
                  <label htmlFor="guestName" className={isPage ? 'block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5' : 'block text-sm font-semibold text-gray-700 mb-2'}>
                    이름 <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="guestName"
                    type="text"
                    value={guestInfo.name}
                    onChange={(e) => {
                      setGuestInfo((prev) => ({ ...prev, name: e.target.value }));
                      setErrors((prev) => ({ ...prev, reporterName: undefined }));
                    }}
                    autoComplete="name"
                    className={`w-full border rounded-lg focus:ring-2 focus:ring-water-blue-500 outline-none ${
                      isPage ? 'px-3 py-2 text-sm' : 'px-4 py-2'
                    } ${errors.reporterName ? 'border-red-500' : 'border-gray-300'}`}
                    placeholder="성함 또는 업체명"
                  />
                  {errors.reporterName && <p className="text-red-500 text-sm mt-1">{errors.reporterName}</p>}
                </div>
                <div className={isPage ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'grid grid-cols-1 md:grid-cols-2 gap-3'}>
                  <div>
                    <label htmlFor="guestPhone" className={isPage ? 'block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5' : 'block text-sm font-semibold text-gray-700 mb-2'}>
                      연락처 (전화)
                    </label>
                    <input
                      id="guestPhone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel"
                      maxLength={13}
                      value={guestInfo.phone}
                      onChange={(e) => {
                        setGuestInfo((prev) => ({ ...prev, phone: formatKoreanMobileInput(e.target.value) }));
                        setErrors((prev) => ({ ...prev, reporterContact: undefined }));
                      }}
                      className={`w-full border border-gray-300 rounded-lg focus:ring-2 focus:ring-water-blue-500 outline-none ${isPage ? 'px-3 py-2 text-sm' : 'px-4 py-2'}`}
                      placeholder="010-0000-0000"
                    />
                  </div>
                  <div>
                    <label htmlFor="guestEmail" className={isPage ? 'block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5' : 'block text-sm font-semibold text-gray-700 mb-2'}>
                      이메일
                    </label>
                    <input
                      id="guestEmail"
                      type="email"
                      value={guestInfo.email}
                      onChange={(e) => {
                        setGuestInfo((prev) => ({ ...prev, email: e.target.value }));
                        setErrors((prev) => ({ ...prev, reporterContact: undefined }));
                      }}
                      autoComplete="email"
                      className={`w-full border border-gray-300 rounded-lg focus:ring-2 focus:ring-water-blue-500 outline-none ${isPage ? 'px-3 py-2 text-sm' : 'px-4 py-2'}`}
                      placeholder="example@email.com"
                    />
                  </div>
                </div>
                {errors.reporterContact && (
                  <p className="text-red-500 text-sm">{errors.reporterContact}</p>
                )}
                <p className="text-xs text-gray-600">전화·이메일 중 <strong className="text-gray-700">하나 이상</strong> 입력해 주세요.</p>
              </div>
            </div>
          )}

          {/* 등록 중 프로그레스바 */}
          {isSubmitting && (
            <div className={isPage ? 'relative z-20 mb-4 space-y-1.5' : 'relative z-20 mb-6 space-y-2'}>
              <div className="flex items-center gap-2 text-sm text-water-blue-600">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>이슈를 등록하고 있습니다...</span>
              </div>
              <div className="h-1.5 w-full bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full w-1/3 bg-water-blue-500 rounded-full animate-progress-indeterminate" />
              </div>
            </div>
          )}

          {/* 폼 */}
          <form
            onSubmit={handleSubmit}
            className={isPage ? 'space-y-3 sm:space-y-4' : 'space-y-4 md:space-y-6'}
          >
            {/* 제목 */}
            <div>
              <label
                htmlFor="title"
                className={isPage ? 'block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5' : 'block text-sm font-semibold text-gray-700 mb-2'}
              >
                제목 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="title"
                name="title"
                value={formData.title}
                onChange={handleInputChange}
                placeholder="이슈 제목을 입력하세요"
                className={`w-full border rounded-lg focus:ring-2 focus:ring-water-blue-500 focus:border-transparent outline-none transition-all ${
                  isPage ? 'px-3 py-2 text-sm' : 'px-4 py-3 md:py-2 text-base md:text-sm'
                } ${errors.title ? 'border-red-500' : 'border-gray-300'}`}
              />
              {errors.title && <p className="text-red-500 text-sm mt-1">{errors.title}</p>}
            </div>

            <div>
              <label
                className={isPage ? 'block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5' : 'block text-sm font-semibold text-gray-700 mb-2'}
              >
                설명 <span className="text-red-500">*</span>
              </label>
              <div className={errors.description ? 'ring-2 ring-red-500 rounded-lg' : ''}>
                <EditorWithFallback
                  value={formData.description}
                  onChange={(v) => setFormData((prev) => ({ ...prev, description: v }))}
                  placeholder="내용을 입력하세요."
                  height={editorHeight}
                  disabled={isSubmitting}
                  hideImageUpload={hideBodyImageButton}
                />
              </div>
              {errors.description && <p className="text-red-500 text-sm mt-1">{errors.description}</p>}
            </div>

            {/* 첨부 파일 - input을 body에 포털하여 Dialog 포커스 트랩 영향 회피 */}
            {typeof document !== 'undefined' &&
              createPortal(
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  tabIndex={-1}
                  aria-hidden
                  style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }}
                  onChange={(e) => {
                    const files = e.target.files;
                    if (!files?.length) return;
                    processFiles(files);
                    e.target.value = '';
                  }}
                />,
                document.body
              )}
            <div data-file-attach-button="true">
              <label
                className={
                  isPage
                    ? 'block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5'
                    : 'block text-sm font-semibold text-gray-700 mb-2'
                }
              >
                <Paperclip className={`inline mr-2 ${isPage ? 'w-3.5 h-3.5 sm:w-4 sm:h-4' : 'w-4 h-4'}`} />
                첨부 파일
              </label>
              <div
                className={`relative border-2 border-dashed rounded-lg text-center transition-colors ${
                  isPage
                    ? 'p-3 sm:p-4 min-h-[72px] sm:min-h-[88px]'
                    : 'p-4 md:p-6 min-h-[90px] md:min-h-[120px]'
                } ${
                  isDragOver
                    ? 'border-water-blue-500 bg-water-blue-50'
                    : 'border-gray-300 hover:border-water-blue-500'
                }`}
                onDragOver={handleDragOver}
                onDragEnter={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <button
                  type="button"
                  onClick={() => {
                    filePickerOpenRef.current = true;
                    fileInputRef.current?.click();
                    setTimeout(() => { filePickerOpenRef.current = false; }, 3000);
                  }}
                  className="absolute inset-0 w-full h-full z-10 cursor-pointer focus:outline-none focus:ring-2 focus:ring-water-blue-500 focus:ring-inset rounded-lg"
                />
                <div className="pointer-events-none relative z-0">
                  <Upload
                    className={`mx-auto ${isPage ? 'w-7 h-7 sm:w-8 sm:h-8 mb-1' : 'w-8 h-8 md:w-10 md:h-10 mb-1.5 md:mb-2'} ${isDragOver ? 'text-water-blue-500' : 'text-gray-400'}`}
                  />
                  <p
                    className={`${isPage ? 'text-xs sm:text-sm' : 'text-sm'} mb-1 ${isDragOver ? 'text-water-blue-600 font-medium' : 'text-gray-600'}`}
                  >
                    {isDragOver ? '파일을 여기에 놓으세요' : (
                      <><span className="hidden sm:inline">파일을 클릭하거나 드래그하여 추가</span><span className="sm:hidden">탭하여 파일 추가</span></>
                    )}
                  </p>
                  <p className="text-xs text-gray-400">파일당 최대 10MB</p>
                </div>
                {errors.attachments && <p className="text-red-500 text-sm mt-2 relative z-20">{errors.attachments}</p>}

                {/* 업로드 준비 상태 표시 - z-20으로 input 위에 올려 X 버튼 클릭 가능 */}
                {attachments.length > 0 && (
                  <div className="mt-3 flex items-center gap-2 px-3 py-2 bg-water-blue-50 border border-water-blue-200 rounded-lg relative z-20">
                    <Paperclip className="w-4 h-4 text-water-blue-600 flex-shrink-0" />
                    <span className="text-sm font-medium text-water-blue-800">
                      {attachments.length}개 파일 준비됨 (등록 시 함께 업로드)
                    </span>
                  </div>
                )}

                {/* 업로드된 파일 목록 */}
                {attachments.length > 0 && (
                  <div className="mt-4 space-y-2 relative z-20">
                    {attachments.map((file, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg border border-gray-200">
                        <div className="flex items-center space-x-2 flex-1 min-w-0">
                          <div className="flex-shrink-0">
                            <File className="w-4 h-4 text-gray-500" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-800 truncate">{file.name}</p>
                            <p className="text-xs text-gray-500">
                              {(file.size / 1024 / 1024).toFixed(2)} MB
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setAttachments(attachments.filter((_, i) => i !== idx));
                          }}
                          className="ml-2 flex-shrink-0 p-1 text-red-500 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className={isPage ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
              {/* 우선순위 */}
              <div>
                <label
                  htmlFor="priority"
                  className={isPage ? 'block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5' : 'block text-sm font-semibold text-gray-700 mb-2'}
                >
                  우선순위
                </label>
                <select
                  id="priority"
                  name="priority"
                  value={formData.priority}
                  onChange={handleInputChange}
                  className={`w-full border border-gray-300 rounded-lg focus:ring-2 focus:ring-water-blue-500 focus:border-transparent outline-none transition-all bg-white ${
                    isPage ? 'px-3 py-2 text-sm' : 'px-4 py-3 md:py-2 text-base md:text-sm'
                  }`}
                >
                  <option value={Priority.LOW}>낮음</option>
                  <option value={Priority.MEDIUM}>보통</option>
                  <option value={Priority.HIGH}>높음</option>
                  <option value={Priority.URGENT}>긴급</option>
                </select>
              </div>

              {/* 카테고리 */}
              <div>
                <label
                  htmlFor="category"
                  className={isPage ? 'block text-xs sm:text-sm font-semibold text-gray-700 mb-1.5' : 'block text-sm font-semibold text-gray-700 mb-2'}
                >
                  카테고리 <span className="text-red-500">*</span>
                </label>
                <select
                  id="category"
                  name="category"
                  value={formData.category}
                  onChange={handleInputChange}
                  className={`w-full border rounded-lg focus:ring-2 focus:ring-water-blue-500 focus:border-transparent outline-none transition-all bg-white ${
                    isPage ? 'px-3 py-2 text-sm' : 'px-4 py-3 md:py-2 text-base md:text-sm'
                  } ${errors.category ? 'border-red-500' : 'border-gray-300'}`}
                >
                  <option value="">카테고리 선택</option>
                  {categories.map(cat => (
                    <option key={cat.code} value={cat.code}>{cat.name}</option>
                  ))}
                </select>
                {errors.category && <p className="text-red-500 text-sm mt-1">{errors.category}</p>}
              </div>
            </div>

            {!hideReferenceAssign && (
            <>
            {/* 참조자 배정 */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                참조자 배정
              </label>
              <div className="border border-gray-300 rounded-lg p-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    {selectedCC.length > 0 ? (
                      <div>
                        <div className="text-xs text-gray-600 mb-1">참조자 ({selectedCC.length})</div>
                        <div className="flex flex-wrap gap-1">
                          {selectedCC.map((cc) => (
                            <span
                              key={cc.id}
                              className="inline-flex items-center space-x-1 px-2 py-1 bg-gray-100 text-gray-700 rounded-full text-xs"
                            >
                              <span>{cc.name}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-sm text-gray-400">참조자가 배정되지 않았습니다</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAssigneeModalOpen(true)}
                    className="flex items-center justify-center px-3 py-2 sm:py-1.5 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors text-sm w-full sm:w-auto shrink-0"
                  >
                    참조자 추가
                  </button>
                </div>
              </div>
            </div>

            {/* 참조자 배정 모달 */}
            <AssigneeAssignment
              currentCC={selectedCC}
              onAssignmentChange={(cc) => {
                setSelectedCC(cc);
              }}
              isOpen={isAssigneeModalOpen}
              onClose={() => setIsAssigneeModalOpen(false)}
            />
            </>
            )}

            {!hideRelatedIssues && (
            <>
            {/* 연관 이슈 링크 */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                <LinkIcon className="w-4 h-4 inline mr-2" />
                연관 이슈 링크
              </label>
              <p className="text-xs text-gray-500 mb-2">
                이 이슈와 관련된 다른 이슈를 연결할 수 있습니다.
              </p>
              <div className="space-y-2">
                {/* 선택된 이슈 표시 */}
                {selectedRelatedIssues.length > 0 && (
                  <div className="border-2 border-water-blue-200 rounded-lg p-3 bg-water-blue-50">
                    <p className="text-xs font-medium text-gray-700 mb-2">
                      선택된 연관 이슈 ({selectedRelatedIssues.length}개)
                    </p>
                    <div className="space-y-2">
                      {issues
                        .filter(issue => selectedRelatedIssues.includes(issue.id))
                        .map(issue => (
                          <div
                            key={issue.id}
                            className="flex items-center justify-between p-2 bg-white rounded-lg border border-water-blue-200"
                          >
                            <div className="flex items-center space-x-2 flex-1 min-w-0">
                              <LinkIcon className="w-4 h-4 text-water-blue-600 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800 truncate">{issue.title}</p>
                                <p className="text-xs text-gray-500">ID: {issue.id}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedRelatedIssues(prev => prev.filter(id => id !== issue.id))}
                              className="ml-2 p-1 hover:bg-red-100 rounded transition-colors"
                            >
                              <X className="w-4 h-4 text-red-600" />
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
                {/* 연관 이슈 선택 버튼 */}
                <button
                  type="button"
                  onClick={() => setIsRelatedIssuesModalOpen(true)}
                  className="w-full flex items-center justify-center space-x-2 px-4 py-2 border-2 border-dashed border-gray-300 rounded-lg hover:border-water-blue-400 hover:bg-water-blue-50 transition-colors text-gray-700"
                >
                  <LinkIcon className="w-4 h-4 text-water-blue-600" />
                  <span className="text-sm font-medium">연관 이슈 선택하기</span>
                </button>
              </div>
            </div>

            {/* 연관 이슈 선택 모달 */}
            <RelatedIssuesModal
              isOpen={isRelatedIssuesModalOpen}
              onClose={() => setIsRelatedIssuesModalOpen(false)}
              selectedIssues={selectedRelatedIssues}
              onSelectionChange={setSelectedRelatedIssues}
              currentUser={user}
            />
            </>
            )}

            {/* 버튼 그룹 */}
            <DialogFooter
              className={
                isPage
                  ? 'pt-3 border-t border-gray-200 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end sm:gap-3'
                  : 'pt-4 border-t border-gray-200 flex flex-col-reverse sm:flex-row gap-2 sm:gap-0 sm:justify-end'
              }
            >
              <button
                type="button"
                onClick={handleCancel}
                disabled={isSubmitting}
                className={
                  isPage
                    ? 'w-full sm:w-auto flex items-center justify-center px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:bg-transparent'
                    : 'w-full sm:w-auto flex items-center justify-center px-6 py-3 sm:py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:bg-transparent'
                }
              >
                취소
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className={
                  isPage
                    ? 'w-full sm:w-auto flex items-center justify-center space-x-2 px-4 py-2 text-sm bg-water-blue-600 text-white rounded-lg hover:bg-water-blue-700 transition-colors font-medium disabled:opacity-70 disabled:cursor-not-allowed disabled:hover:bg-water-blue-600'
                    : 'w-full sm:w-auto flex items-center justify-center space-x-2 px-6 py-3 sm:py-2 bg-water-blue-600 text-white rounded-lg hover:bg-water-blue-700 transition-colors font-medium disabled:opacity-70 disabled:cursor-not-allowed disabled:hover:bg-water-blue-600'
                }
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{isSubmitting ? '등록 중...' : '등록'}</span>
              </button>
            </DialogFooter>
          </form>
        </div>
  );

  return (
    <>
      {variant === 'page' ? (
        <div className="bg-white min-h-screen pb-6">
          {formBody}
        </div>
      ) : (
        <Dialog open={isOpen} onOpenChange={(open) => { if (!open && isSubmitting) return; if (!open) handleCancel(); }}>
          <DialogContent
            className="max-w-[95vw] md:max-w-5xl max-h-[95vh] md:max-h-[90vh] overflow-y-auto z-[10005]"
            overlayOpacity={0.5}
            preventCloseRef={filePickerOpenRef}
          >
            <VisuallyHidden>
              <DialogTitle>새 이슈 등록</DialogTitle>
              <DialogDescription>새로운 이슈를 등록하고 관리하세요.</DialogDescription>
            </VisuallyHidden>
            {formBody}
          </DialogContent>
        </Dialog>
      )}

    {/* 작성 취소 확인 모달 */}
    <Dialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
      <DialogContent className="sm:max-w-[400px] z-[10010]">
        <DialogHeader>
          <DialogTitle>작성 취소</DialogTitle>
          <DialogDescription>
            작성 중인 내용이 있습니다. 정말 취소하시겠습니까?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <button
            onClick={() => setShowCancelConfirm(false)}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium"
          >
            계속 작성
          </button>
          <button
            onClick={() => { setShowCancelConfirm(false); onClose(); }}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
          >
            취소하기
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
};

export default CreateIssueModal;
