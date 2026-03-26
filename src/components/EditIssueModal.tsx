import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { useApp } from '../context/AppContext';
import { issuesApi, filesApi, parseArray } from '../api';
import { invalidateOnStatusChange } from '../query/invalidateDashboard';
import type { Issue } from '../types';
import { Priority, Rank, statusCodeToStatus } from '../types';
import { useUserNames } from '../hooks/useUserNames';
import { Save, X, Upload, Link as LinkIcon, Paperclip, File, Download, Trash2 } from 'lucide-react';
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

interface EditIssueModalProps {
  issueId: string;
  /** 부모에서 전달 시 context 조회 없이 사용 (API 상세에서 연 이슈 수정 시 필수) */
  issue?: Issue;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void; // 수정 성공 시 콜백
}

const priorityToCode = (p: Priority): number => {
  const map = { [Priority.LOW]: 0, [Priority.MEDIUM]: 1, [Priority.HIGH]: 2, [Priority.URGENT]: 3 } as Record<Priority, number>;
  return map[p] ?? 1;
};

const priorityCodeToPriority = (code: number): Priority => {
  const map: Record<number, Priority> = { 0: Priority.LOW, 1: Priority.MEDIUM, 2: Priority.HIGH, 3: Priority.URGENT };
  return map[code] ?? Priority.MEDIUM;
};

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const EditIssueModal: React.FC<EditIssueModalProps> = ({ issueId, issue: issueProp, isOpen, onClose, onSuccess }) => {
  const queryClient = useQueryClient();
  const { user, issues, updateIssue } = useApp();

  // 부모에서 전달된 issue 우선 사용 (API 상세 조회 이슈), 없으면 context에서 조회
  const issue = issueProp ?? issues.find(i => i.id === issueId);

  // API: 이슈 목록 (선택된 연관 이슈 표시용)
  const { data: listData } = useQuery({
    queryKey: ['issues', 'list', 'edit-modal'],
    queryFn: async () => {
      const res = await issuesApi.getList();
      return parseArray<{ issueSid: number; title: string; shortDescription?: string; statusCode: number | string; priority: number; userId: string; referenceIds?: string[]; createdAt: string; reopen?: boolean }>(res.data);
    },
    enabled: isOpen && !!user,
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

  const issuesForDisplay = useMemo(() => {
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

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    priority: Priority.MEDIUM,
    category: '',
    cc: [] as Array<{ id: string; name: string }>,
    readLevel: Rank.SAWON
  });
  const [attachments, setAttachments] = useState<File[]>([]);
  const [errors, setErrors] = useState<{ title?: string; description?: string; category?: string; attachments?: string }>({});
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedCC, setSelectedCC] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedRelatedIssues, setSelectedRelatedIssues] = useState<string[]>([]);
  const [isAssigneeModalOpen, setIsAssigneeModalOpen] = useState(false);
  const [isRelatedIssuesModalOpen, setIsRelatedIssuesModalOpen] = useState(false);
  const [categories, setCategories] = useState<Array<{ code: number; name: string }>>([]);
  const [deletedFileIds, setDeletedFileIds] = useState<Set<string>>(new Set());
  const [fileToDelete, setFileToDelete] = useState<{ id: string; name: string } | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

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

  // 이슈 데이터 로드
  useEffect(() => {
    if (issue && isOpen) {
      // API는 category를 숫자(code)로 반환, select value는 문자열로 사용
      const catVal = issue.category != null && String(issue.category).trim() !== ''
        ? String(issue.category)
        : '';
      setFormData({
        title: issue.title,
        description: issue.description,
        priority: issue.priority,
        category: catVal,
        cc: issue.cc || [],
        readLevel: issue.readLevel
      });
      setSelectedCC(issue.cc || []);
      setSelectedRelatedIssues(
        Array.isArray(issue.relatedIssues)
          ? issue.relatedIssues.map((r) => (typeof r === 'string' ? r : r.id))
          : []
      );
      setAttachments([]);
      setErrors({});
    }
  }, [issue, isOpen]);

  // 모달이 닫힐 때 폼 초기화
  useEffect(() => {
    if (!isOpen) {
      setAttachments([]);
      setErrors({});
      setDeletedFileIds(new Set());
      setFileToDelete(null);
      setIsAssigneeModalOpen(false);
      setIsRelatedIssuesModalOpen(false);
      setIsDragOver(false);
    }
  }, [isOpen]);

  if (!issue) {
    return null;
  }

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

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm() || !issue) return;

    const categoryNum = formData.category ? Number(formData.category) : (categories[0]?.code ?? 0);

    // 파일 변경 여부 — 새 파일 추가 또는 기존 파일 삭제가 있을 때만 existingFileIds를 전송
    const hasFileChanges = attachments.length > 0 || deletedFileIds.size > 0;
    const keepFileIds = hasFileChanges
      ? (issue.attachments ?? [])
          .filter((att) => !deletedFileIds.has(att.id))
          .map((att) => Number(att.id))
      : undefined;

    try {
      await issuesApi.update(
        issueId,
        {
          title: formData.title,
          description: formData.description,
          category: categoryNum,
          priority: priorityToCode(formData.priority),
          relatedIssueIds: selectedRelatedIssues.length > 0 ? selectedRelatedIssues : undefined,
          existingFileIds: keepFileIds,
        },
        attachments.length > 0 ? attachments : undefined
      );
      const categoryName = categories.find(c => String(c.code) === formData.category)?.name ?? formData.category;
      updateIssue(issueId, {
        title: formData.title,
        description: formData.description,
        priority: formData.priority,
        category: categoryName,
        cc: selectedCC,
        relatedIssues: selectedRelatedIssues.length > 0 ? selectedRelatedIssues : undefined
      });
      invalidateOnStatusChange(queryClient);
      await queryClient.invalidateQueries({ queryKey: ['issue', 'detail', issueId] });
      onClose();
      onSuccess?.();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: unknown } };
      console.error('수정 실패:', err);
      const msg = axiosErr.response?.data && typeof axiosErr.response.data === 'object' && 'message' in axiosErr.response.data
        ? String((axiosErr.response.data as { message?: string }).message)
        : '수정에 실패했습니다. 다시 시도해주세요.';
      toast.error(msg);
    }
  };

  const handleCancel = () => {
    if (formData.title !== issue.title || formData.description !== issue.description) {
      setShowCancelConfirm(true);
    } else {
      onClose();
    }
  };

  const handleConfirmDeleteFile = () => {
    if (!fileToDelete) return;
    setDeletedFileIds((prev) => new Set(prev).add(fileToDelete.id));
    setFileToDelete(null);
  };

  return (
    <>
    <Dialog open={isOpen} onOpenChange={handleCancel}>
      <DialogContent className="max-w-[95vw] md:max-w-5xl max-h-[95vh] md:max-h-[90vh] overflow-y-auto z-[10005]">
        <VisuallyHidden>
          <DialogTitle>이슈 수정</DialogTitle>
          <DialogDescription>이슈 정보를 수정하고 관리하세요.</DialogDescription>
        </VisuallyHidden>
        
        <div className="p-6">
          {/* 헤더 */}
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-gray-800">이슈 수정</h2>
            <p className="text-gray-600 mt-1">이슈 정보를 수정하고 관리하세요.</p>
          </div>

          {/* 폼 */}
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* 제목 */}
            <div>
              <label htmlFor="title" className="block text-sm font-semibold text-gray-700 mb-2">
                제목 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                id="title"
                name="title"
                value={formData.title}
                onChange={handleInputChange}
                placeholder="이슈 제목을 입력하세요"
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-water-blue-500 focus:border-transparent outline-none transition-all ${
                  errors.title ? 'border-red-500' : 'border-gray-300'
                }`}
              />
              {errors.title && <p className="text-red-500 text-sm mt-1">{errors.title}</p>}
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                설명 <span className="text-red-500">*</span>
              </label>
              <div className={errors.description ? 'ring-2 ring-red-500 rounded-lg' : ''}>
                <EditorWithFallback
                  key={issueId}
                  value={formData.description}
                  onChange={(v) => setFormData((prev) => ({ ...prev, description: v }))}
                  placeholder="내용을 입력하세요."
                  height="480px"
                />
              </div>
              {errors.description && <p className="text-red-500 text-sm mt-1">{errors.description}</p>}
            </div>

            {/* 첨부 파일 */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                <Paperclip className="w-4 h-4 inline mr-2" />
                첨부 파일
              </label>
              {/* 기존 첨부파일 (issue.attachments) */}
              {issue.attachments && issue.attachments.length > 0 && (
                <div className="mb-4 space-y-2">
                  <p className="text-xs text-gray-500">첨부된 파일</p>
                  {issue.attachments.map((att) => (
                        <div
                          key={att.id}
                          className={`flex items-center justify-between p-2 rounded-lg border ${
                            deletedFileIds.has(att.id)
                              ? 'bg-red-50 border-red-300'
                              : 'bg-gray-50 border-gray-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <File className="w-4 h-4 text-gray-500 flex-shrink-0" />
                            <span className="text-sm text-gray-800 truncate">{att.name}</span>
                            {att.size != null && att.size > 0 && (
                              <span className="text-xs text-gray-500 flex-shrink-0">
                                ({(att.size / 1024 / 1024).toFixed(2)} MB)
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await filesApi.downloadFile(att.id, att.name);
                                } catch {
                                  toast.error('파일 다운로드에 실패했습니다.');
                                }
                              }}
                              className="p-1.5 text-water-blue-600 hover:bg-water-blue-50 rounded transition-colors"
                              title="다운로드"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setFileToDelete({ id: att.id, name: att.name })}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors"
                              title="삭제"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                    ))}
                </div>
              )}
              <div
                className={`relative border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
                  isDragOver
                    ? 'border-water-blue-500 bg-water-blue-50'
                    : 'border-gray-300 hover:border-water-blue-500'
                }`}
                onDragOver={handleDragOver}
                onDragEnter={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  id="attachments"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) processFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <label
                  htmlFor="attachments"
                  className="cursor-pointer block"
                >
                  <Upload className={`w-10 h-10 mx-auto mb-2 ${isDragOver ? 'text-water-blue-500' : 'text-gray-400'}`} />
                  <p className={`text-sm mb-1 ${isDragOver ? 'text-water-blue-600 font-medium' : 'text-gray-600'}`}>
                    {isDragOver ? '파일을 여기에 놓으세요' : '새 파일 추가 (드래그 또는 클릭)'}
                  </p>
                  <p className="text-xs text-gray-400">모든 파일 형식 지원 (최대 10MB)</p>
                </label>
                {errors.attachments && (
                  <p className="text-red-500 text-sm mt-2">{errors.attachments}</p>
                )}

                {/* 새로 추가할 파일 목록 */}
                {attachments.length > 0 && (
                  <div className="mt-4 space-y-2">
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 우선순위 */}
              <div>
                <label htmlFor="priority" className="block text-sm font-semibold text-gray-700 mb-2">
                  우선순위
                </label>
                <select
                  id="priority"
                  name="priority"
                  value={formData.priority}
                  onChange={handleInputChange}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-water-blue-500 focus:border-transparent outline-none transition-all bg-white"
                >
                  <option value={Priority.LOW}>낮음</option>
                  <option value={Priority.MEDIUM}>보통</option>
                  <option value={Priority.HIGH}>높음</option>
                  <option value={Priority.URGENT}>긴급</option>
                </select>
              </div>

              {/* 카테고리 */}
              <div>
                <label htmlFor="category" className="block text-sm font-semibold text-gray-700 mb-2">
                  카테고리 <span className="text-red-500">*</span>
                </label>
                <select
                  id="category"
                  name="category"
                  value={formData.category}
                  onChange={handleInputChange}
                  className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-water-blue-500 focus:border-transparent outline-none transition-all bg-white ${
                    errors.category ? 'border-red-500' : 'border-gray-300'
                  }`}
                >
                  <option value="">카테고리 선택</option>
                  {categories.map(cat => (
                    <option key={cat.code} value={cat.code}>{cat.name}</option>
                  ))}
                </select>
                {errors.category && <p className="text-red-500 text-sm mt-1">{errors.category}</p>}
              </div>
            </div>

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
                      {issuesForDisplay
                        .filter(i => selectedRelatedIssues.includes(i.id))
                        .map(i => (
                          <div
                            key={i.id}
                            className="flex items-center justify-between p-2 bg-white rounded-lg border border-water-blue-200"
                          >
                            <div className="flex items-center space-x-2 flex-1 min-w-0">
                              <LinkIcon className="w-4 h-4 text-water-blue-600 flex-shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-gray-800 truncate">{i.title}</p>
                                <p className="text-xs text-gray-500">ID: {i.id}</p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedRelatedIssues(prev => prev.filter(id => id !== i.id))}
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
              excludeIssueId={issueId}
            />

            {/* 버튼 그룹 */}
            <DialogFooter className="pt-4 border-t border-gray-200">
              <button
                type="button"
                onClick={handleCancel}
                className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
              >
                취소
              </button>
              <button
                type="submit"
                className="flex items-center space-x-2 px-6 py-2 bg-water-blue-600 text-white rounded-lg hover:bg-water-blue-700 transition-colors font-medium"
              >
                <Save className="w-4 h-4" />
                <span>저장</span>
              </button>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>

    {/* 편집 취소 확인 모달 */}
    <Dialog open={showCancelConfirm} onOpenChange={setShowCancelConfirm}>
      <DialogContent className="sm:max-w-[400px] z-[10010]">
        <DialogHeader>
          <DialogTitle>수정 취소</DialogTitle>
          <DialogDescription>
            작성 중인 내용이 있습니다. 정말 취소하시겠습니까?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <button
            onClick={() => setShowCancelConfirm(false)}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium"
          >
            계속 수정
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

    {/* 첨부파일 삭제 확인 모달 */}
    <Dialog open={!!fileToDelete} onOpenChange={(open) => !open && setFileToDelete(null)}>
      <DialogContent className="sm:max-w-[425px] z-[10010]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-red-600">
            <Trash2 className="w-5 h-5" />
            첨부파일 삭제
          </DialogTitle>
          <DialogDescription>
            첨부 파일을 삭제 목록에 추가합니다.
            <p>수정 완료 시 영구적으로 삭제됩니다. 계속하시겠습니까?</p>
            {fileToDelete && (
              <span className="block mt-2 font-medium text-gray-800">{fileToDelete.name}</span>
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <button
            onClick={() => setFileToDelete(null)}
            className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium"
          >
            취소
          </button>
          <button
            onClick={handleConfirmDeleteFile}
            className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
          >
            삭제 목록에 추가
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
};

export default EditIssueModal;
