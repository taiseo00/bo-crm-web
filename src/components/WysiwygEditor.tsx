/**
 * Toast UI Editor 기반 WYSIWYG 에디터
 * 네이버 카페 스타일 - 입력 즉시 서식 적용
 */
import React, { useRef, useEffect, useCallback } from 'react';
import { Editor } from '@toast-ui/react-editor';
import { toast } from 'react-toastify';
import { AlignLeft, AlignCenter, AlignRight, AlignJustify } from 'lucide-react';
import '@toast-ui/editor/dist/toastui-editor.css';
import { filesApi } from '../api';
import { alignmentPlugin } from '../plugins/alignmentPlugin';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const ALIGN_BUTTONS = [
  { name: 'alignLeft', tooltip: '왼쪽 정렬', Icon: AlignLeft },
  { name: 'alignCenter', tooltip: '가운데 정렬', Icon: AlignCenter },
  { name: 'alignRight', tooltip: '오른쪽 정렬', Icon: AlignRight },
  { name: 'alignJustify', tooltip: '양쪽 정렬', Icon: AlignJustify },
] as const;

export interface WysiwygEditorProps {
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  height?: string;
  disabled?: boolean;
  className?: string;
}

const WysiwygEditor: React.FC<WysiwygEditorProps> = ({
  value,
  onChange,
  placeholder = '내용을 입력하세요.',
  height = '240px',
  disabled = false,
  className = '',
}) => {
  const editorRef = useRef<Editor>(null);
  const isUploadingImageRef = useRef(false);

  const handleChange = useCallback(() => {
    if (disabled) return;
    const instance = editorRef.current?.getInstance?.();
    const html = (instance as { getHTML?: () => string })?.getHTML?.() ?? '';
    onChange(html);
  }, [onChange, disabled]);

  const addImageBlobHook = useCallback(
    async (blob: Blob | File, callback: (url: string, altText?: string) => void) => {
      if (disabled || isUploadingImageRef.current) return;
      const file = blob instanceof File ? blob : new File([blob], 'image.png', { type: blob.type });
      if (!file.type.startsWith('image/')) {
        toast.error('이미지 파일만 업로드할 수 있습니다.');
        return;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        toast.error('이미지는 10MB 이하여야 합니다.');
        return;
      }
      isUploadingImageRef.current = true;
      try {
        const { fileUrl, originName } = await filesApi.uploadForInline(file);
        callback(fileUrl, originName);
        toast.success('이미지가 삽입되었습니다.');
      } catch (err) {
        console.error('이미지 업로드 실패:', err);
        toast.error('이미지 업로드에 실패했습니다.');
      } finally {
        isUploadingImageRef.current = false;
      }
    },
    [disabled]
  );

  // 외부에서 value가 변경될 때만 에디터 동기화 (모달 열릴 때 등). HTML/마크다운 형식 자동 감지.
  useEffect(() => {
    const instance = editorRef.current?.getInstance?.() as { getHTML?: () => string; getMarkdown?: () => string; setHTML?: (v: string) => void; setMarkdown?: (v: string) => void };
    if (!instance) return;
    const isHtml = /<\s*(p|div|h[1-6]|span|img|br|ul|ol|li|blockquote|pre|code|table|tr|td|th)\b/i.test(value);
    const current = isHtml ? instance.getHTML?.() ?? '' : instance.getMarkdown?.() ?? '';
    if (current !== value) {
      if (isHtml) instance.setHTML?.(value);
      else instance.setMarkdown?.(value);
    }
  }, [value]);

  const handleAlign = useCallback((name: string) => {
    const instance = editorRef.current?.getInstance?.();
    if (!instance) return;
    instance.focus?.();
    (instance as { exec?: (name: string) => void }).exec?.(name);
  }, []);

  return (
    <div className={`wysiwyg-editor-wrapper relative ${className}`} data-disabled={disabled}>
      <style>{`
        .wysiwyg-editor-wrapper .ProseMirror img,
        .wysiwyg-editor-wrapper [contenteditable="true"] img {
          max-width: 400px;
          height: auto;
          border-radius: 0.5rem;
          border: 1px solid #e5e7eb;
        }
        /* img는 text-align에 반응하지 않으므로 margin으로 정렬 */
        .wysiwyg-editor-wrapper .ProseMirror p[style*="text-align: center"] img,
        .wysiwyg-editor-wrapper [contenteditable="true"] p[style*="text-align: center"] img {
          display: block;
          margin-left: auto;
          margin-right: auto;
        }
        .wysiwyg-editor-wrapper .ProseMirror p[style*="text-align: right"] img,
        .wysiwyg-editor-wrapper [contenteditable="true"] p[style*="text-align: right"] img {
          display: block;
          margin-left: auto;
          margin-right: 0;
        }
      `}</style>
      {disabled && (
        <div className="absolute inset-0 z-10 bg-white/60 cursor-not-allowed rounded" aria-hidden />
      )}
      <div className="flex items-center gap-0.5 px-3 py-2 border border-b-0 border-gray-200 rounded-t-lg bg-gray-50">
        <span className="text-xs text-gray-500 mr-2">정렬</span>
        {ALIGN_BUTTONS.map(({ name, tooltip, Icon }) => (
          <button
            key={name}
            type="button"
            title={tooltip}
            onMouseDown={(e) => {
              e.preventDefault();
              if (!disabled) handleAlign(name);
            }}
            disabled={disabled}
            className="p-1.5 rounded hover:bg-gray-200 text-gray-600 hover:text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Icon className="w-4 h-4" />
          </button>
        ))}
      </div>
      <Editor
        ref={editorRef}
        initialValue={value}
        initialEditType="wysiwyg"
        previewStyle="vertical"
        height={height}
        placeholder={placeholder}
        hideModeSwitch={true}
        useCommandShortcut={true}
        onChange={handleChange}
        hooks={{ addImageBlobHook }}
        plugins={[alignmentPlugin]}
        toolbarItems={[
          ['heading', 'bold', 'italic', 'strike'],
          ['hr', 'quote'],
          ['ul', 'ol', 'task'],
          ['table', 'link', 'image'],
          ['code', 'codeblock'],
        ]}
      />
    </div>
  );
};

export default WysiwygEditor;
