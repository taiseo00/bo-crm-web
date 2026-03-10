import React, { useState, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { File, Send, Paperclip, Trash2, Download } from 'lucide-react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import type { Issue, Opinion } from '../types';
import { useApp } from '../context/AppContext';
import { issuesApi } from '../api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface IssueCommentsProps {
  issue: Issue;
  user: { id: string; name: string } | null;
  initialComments?: Opinion[]; // API 이슈 상세 조회 응답의 comments
  isReadOnly?: boolean; // 읽기 전용 모드 (완료된 이슈 등)
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const IssueComments: React.FC<IssueCommentsProps> = ({ issue, user, initialComments = [], isReadOnly = false }) => {
  const queryClient = useQueryClient();
  const { addNotification, user: currentUser } = useApp();
  const [pendingComments, setPendingComments] = useState<Opinion[]>([]);
  // API comments + 낙관적 추가 댓글 (추가 후 refetch 완료 전까지)
  const comments = [...initialComments, ...pendingComments];
  if (import.meta.env.DEV && comments.length > 0) {
    console.log('[댓글 리스트] comments:', comments);
  }

  useEffect(() => {
    if (import.meta.env.DEV && comments.length > 0) {
      console.log('[댓글 리스트] comments:', comments);
    }
  }, [initialComments, pendingComments]);

  const [commentText, setCommentText] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [commentToDelete, setCommentToDelete] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const newFiles = Array.from(files);
      const oversized = newFiles.filter((f) => f.size > MAX_FILE_SIZE_BYTES);
      if (oversized.length > 0) {
        alert(`파일당 최대 10MB까지 업로드 가능합니다. (초과: ${oversized.map((f) => f.name).join(', ')})`);
      }
      const validFiles = newFiles.filter((f) => f.size <= MAX_FILE_SIZE_BYTES);
      setAttachedFiles((prev) => [...prev, ...validFiles]);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveFile = (index: number) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || (!commentText.trim() && attachedFiles.length === 0)) return;

    const content = commentText.trim();
    const newComment: Opinion = {
      id: Date.now().toString(),
      text: content,
      authorId: user.id,
      authorName: user.name,
      createdAt: new Date(),
      attachments: attachedFiles.map((file, index) => ({
        id: `${Date.now()}-${index}`,
        name: file.name,
        size: file.size,
        type: file.type
      }))
    };
    setCommentText('');
    setAttachedFiles([]);
    setPendingComments(prev => [...prev, newComment]);

    try {
      await issuesApi.addComment(issue.id, content, attachedFiles.length > 0 ? attachedFiles : undefined);
      await queryClient.invalidateQueries({ queryKey: ['issue', 'detail', issue.id] });
      await queryClient.refetchQueries({ queryKey: ['issue', 'detail', issue.id] });
      setPendingComments([]); // refetch 완료 후 제거 (API 응답에 반영됨)
    } catch (err) {
      console.error('댓글 등록 실패:', err);
      setPendingComments(prev => prev.filter(c => c.id !== newComment.id));
      alert('댓글 등록에 실패했습니다. 다시 시도해주세요.');
      return;
    }

    // 알림 전송: 이슈 참조자들에게 댓글 추가 알림
    const notifyUsers = [
      issue.reporterId,
      ...(issue.cc || []).map(cc => cc.id)
    ].filter(id => id !== user.id);
    notifyUsers.forEach(userId => {
      addNotification({
        type: 'OPINION_ADDED',
        title: '새로운 댓글이 추가되었습니다',
        message: `${user.name}님이 "${issue.title}" 이슈에 댓글을 남겼습니다.`,
        issueId: issue.id,
        issueTitle: issue.title,
        userId
      });
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  // 댓글 삭제 권한 확인
  const canDeleteComment = (comment: Opinion): boolean => {
    if (!currentUser) return false;
    // super_admin은 모든 댓글 삭제 가능
    if (currentUser.role === 'super_admin') return true;
    // 댓글 작성자 본인만 삭제 가능
    return comment.authorId === currentUser.id;
  };

  // 댓글 삭제 핸들러
  const handleDeleteClick = (commentId: string) => {
    setCommentToDelete(commentId);
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!commentToDelete) return;
    const isPending = pendingComments.some(c => c.id === commentToDelete);
    if (isPending) {
      setPendingComments(prev => prev.filter(c => c.id !== commentToDelete));
    } else {
      try {
        await issuesApi.deleteComment(commentToDelete);
        await queryClient.invalidateQueries({ queryKey: ['issue', 'detail', issue.id] });
        await queryClient.refetchQueries({ queryKey: ['issue', 'detail', issue.id] });
      } catch (err) {
        console.error('댓글 삭제 실패:', err);
        alert('댓글 삭제에 실패했습니다.');
      }
    }
    setShowDeleteModal(false);
    setCommentToDelete(null);
  };

  const handleDeleteCancel = () => {
    setShowDeleteModal(false);
    setCommentToDelete(null);
  };

  return (
    <>
      <div 
        className="flex flex-col h-full overflow-hidden" 
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="p-4 border-b border-gray-100">
          <h3 className="text-lg font-semibold text-gray-800">댓글</h3>
        </div>

        {/* 댓글 목록 (스크롤 가능) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* 댓글 목록 - 생성일 기준 내림차순 정렬 (최신 것부터) */}
          {[...comments].sort((a, b) => {
            const dateA = new Date(a.createdAt).getTime();
            const dateB = new Date(b.createdAt).getTime();
            return dateB - dateA;
          }).map(comment => (
            <div key={comment.id} className="flex items-start gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-water-blue-500 to-water-teal-500 rounded-full flex items-center justify-center text-white font-bold flex-shrink-0 mt-0.5">
                {comment.authorName.charAt(0)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-gray-800">{comment.authorName}</span>
                    <span className="text-gray-400">•</span>
                    <span className="text-sm text-gray-500">
                      {format(new Date(comment.createdAt), 'yyyy-MM-dd HH:mm', { locale: ko })}
                    </span>
                  </div>
                  {canDeleteComment(comment) && (
                    <button
                      onClick={() => handleDeleteClick(comment.id)}
                      className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                      title="댓글 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-gray-700 whitespace-pre-line break-words leading-relaxed">
                  {comment.text}
                </p>
                {/* 첨부 파일 표시 - 다운로드: GET /api/files/download/{fileSid} */}
                {comment.attachments && comment.attachments.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {comment.attachments.map((attachment) => {
                      const downloadUrl = `/api/files/download/${attachment.id}`;
                      return (
                        <div key={attachment.id} className="flex items-center gap-2 text-xs text-gray-600">
                          <File className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{attachment.name}</span>
                          {attachment.size > 0 && (
                            <span className="text-gray-400 flex-shrink-0">
                              ({formatFileSize(attachment.size)})
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const token = localStorage.getItem('token');
                                const headers: HeadersInit = {};
                                if (token) headers.Authorization = `Bearer ${token}`;
                                const res = await fetch(downloadUrl, { credentials: 'include', headers });
                                if (!res.ok) throw new Error(`다운로드 실패 (${res.status})`);
                                const blob = await res.blob();
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = attachment.name;
                                a.click();
                                URL.revokeObjectURL(url);
                              } catch {
                                alert('파일 다운로드에 실패했습니다.');
                              }
                            }}
                            className="ml-1 p-1 text-water-blue-600 hover:bg-water-blue-50 rounded transition-colors"
                            title="다운로드"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* 댓글 입력 영역 */}
        {!isReadOnly && (
          <div className="p-4 border-t border-gray-100" data-comment-area="true">
            <form onSubmit={handleSubmitComment} className="space-y-3">
              <textarea
                ref={textareaRef}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="댓글을 입력하세요..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-water-blue-500 focus:border-transparent outline-none resize-none text-sm"
                rows={3}
              />
              
              {/* 첨부된 파일 목록 */}
              {attachedFiles.length > 0 && (
                <div className="space-y-1">
                  {attachedFiles.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-2 bg-gray-50 rounded border border-gray-200 text-xs"
                    >
                      <div className="flex items-center space-x-2 flex-1 min-w-0">
                        <File className="w-3 h-3 text-gray-500 flex-shrink-0" />
                        <span className="text-gray-700 truncate">{file.name}</span>
                        <span className="text-gray-400">({formatFileSize(file.size)})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveFile(index)}
                        className="ml-2 p-1 hover:bg-gray-200 rounded transition-colors text-gray-500"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    onChange={handleFileSelect}
                    className="hidden"
                    id="comment-file-input"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center space-x-1 px-3 py-1.5 text-xs text-gray-600 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                    data-file-attach-button="true"
                  >
                    <Paperclip className="w-3 h-3" />
                    <span>파일 첨부</span>
                  </button>
                  {attachedFiles.length > 0 && (
                    <span className="text-xs text-gray-500">({attachedFiles.length}개)</span>
                  )}
                  <span className="text-xs text-gray-400">파일당 최대 10MB</span>
                </div>
                <button
                  type="submit"
                  disabled={!commentText.trim() && attachedFiles.length === 0}
                  className="flex items-center space-x-2 px-4 py-2 bg-water-blue-600 text-white rounded-lg hover:bg-water-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
                >
                  <Send className="w-4 h-4" />
                  <span>등록</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* 댓글 삭제 확인 모달 */}
      <Dialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
        <DialogContent className="sm:max-w-[425px] z-[10020]">
          <DialogHeader>
            <DialogTitle>댓글 삭제</DialogTitle>
            <DialogDescription>
              정말 이 댓글을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <button
              onClick={handleDeleteCancel}
              className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors text-sm font-medium"
            >
              취소
            </button>
            <button
              onClick={handleDeleteConfirm}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
            >
              삭제
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default IssueComments;
