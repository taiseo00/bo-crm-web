/**
 * Tiptap 기반 WYSIWYG 에디터
 * - 기존 @toast-ui/react-editor 대체
 * - filesApi.uploadForInline 이미지 업로드 유지
 */
import React, { useCallback, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import Link from '@tiptap/extension-link';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import { toast } from 'react-toastify';
import {
  Bold, Italic, Strikethrough, Underline as UnderlineIcon,
  Heading1, Heading2, Heading3,
  List, ListOrdered, ListChecks,
  Quote, Minus, Code, Code2,
  AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Link as LinkIcon, Image as ImageIcon,
  Table as TableIcon, Undo, Redo,
} from 'lucide-react';
import { filesApi } from '../api';

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export interface WysiwygEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  height?: string;
  disabled?: boolean;
  className?: string;
  /** true면 툴바의 본문 이미지 삽입(업로드) 버튼 숨김 — 비로그인 AS 등 */
  hideImageUpload?: boolean;
}

// ── 툴바 버튼 ──────────────────────────────────────────────────────────────
const ToolbarButton: React.FC<{
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}> = ({ onClick, active, disabled, title, children }) => (
  <button
    type="button"
    title={title}
    onMouseDown={(e) => { e.preventDefault(); onClick(); }}
    disabled={disabled}
    className={`p-1.5 rounded text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed
      ${active
        ? 'bg-water-blue-100 text-water-blue-700'
        : 'text-gray-600 hover:bg-gray-200 hover:text-gray-900'
      }`}
  >
    {children}
  </button>
);

const Divider = () => <div className="w-px h-5 bg-gray-300 mx-0.5 self-center" />;

// ── 메인 컴포넌트 ──────────────────────────────────────────────────────────
const WysiwygEditor: React.FC<WysiwygEditorProps> = ({
  value,
  onChange,
  placeholder = '내용을 입력하세요.',
  height = '240px',
  disabled = false,
  className = '',
  hideImageUpload = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isUploadingRef = useRef(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // StarterKit 내 heading: H1~H4
        heading: { levels: [1, 2, 3, 4] },
        // StarterKit 내 bulletList/orderedList/blockquote/code/codeBlock/strike 등 기본 활성화
      }),
      Underline,
      TextAlign.configure({ types: ['heading', 'paragraph', 'listItem', 'image'] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Link.configure({ openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } }),
      Image.configure({ inline: false, allowBase64: false }),
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    editable: !disabled,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
  });

  // 외부 value 동기화 (모달 열릴 때 등 - 에디터 포커스 없을 때만)
  React.useEffect(() => {
    if (!editor) return;
    const current = editor.getHTML();
    if (current !== value && !editor.isFocused) {
      editor.commands.setContent(value, false);
    }
  }, [value, editor]);

  // disabled 상태 동기화
  React.useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [disabled, editor]);

  // ── 이미지 업로드 ──────────────────────────────────────────────────────
  const uploadImage = useCallback(async (file: File) => {
    if (isUploadingRef.current) return;
    if (!file.type.startsWith('image/')) {
      toast.error('이미지 파일만 업로드할 수 있습니다.');
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      toast.error('이미지는 10MB 이하여야 합니다.');
      return;
    }
    isUploadingRef.current = true;
    try {
      const { fileUrl } = await filesApi.uploadForInline(file);
      editor?.chain().focus().setImage({ src: fileUrl, alt: file.name }).run();
      toast.success('이미지가 삽입되었습니다.');
    } catch (err) {
      console.error('이미지 업로드 실패:', err);
      toast.error('이미지 업로드에 실패했습니다.');
    } finally {
      isUploadingRef.current = false;
    }
  }, [editor]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadImage(file);
    e.target.value = '';
  }, [uploadImage]);

  // ── 링크 삽입 ──────────────────────────────────────────────────────────
  const handleLink = useCallback(() => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href ?? '';
    const url = window.prompt('URL을 입력하세요', prev);
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().unsetLink().run();
    } else {
      editor.chain().focus().setLink({ href: url }).run();
    }
  }, [editor]);

  // ── 테이블 삽입 ──────────────────────────────────────────────────────────
  const handleTable = useCallback(() => {
    editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
  }, [editor]);

  if (!editor) return null;

  const btn = (label: string, action: () => void, isActive?: boolean) => (
    <ToolbarButton onClick={action} active={isActive} disabled={disabled} title={label}>
      {label}
    </ToolbarButton>
  );

  return (
    <div className={`tiptap-editor-wrapper border border-gray-200 rounded-lg overflow-hidden ${disabled ? 'opacity-60' : ''} ${className}`}>
      {/* 숨겨진 파일 입력 (이미지 업로드용) */}
      {!hideImageUpload && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileChange}
        />
      )}

      {/* ── 툴바 ── */}
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-gray-200 bg-gray-50">
        {/* 되돌리기 */}
        <ToolbarButton onClick={() => editor.chain().focus().undo().run()} disabled={disabled || !editor.can().undo()} title="실행 취소">
          <Undo className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().redo().run()} disabled={disabled || !editor.can().redo()} title="다시 실행">
          <Redo className="w-4 h-4" />
        </ToolbarButton>

        <Divider />

        {/* 헤딩 */}
        <ToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive('heading', { level: 1 })} disabled={disabled} title="제목 1">
          <Heading1 className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })} disabled={disabled} title="제목 2">
          <Heading2 className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive('heading', { level: 3 })} disabled={disabled} title="제목 3">
          <Heading3 className="w-4 h-4" />
        </ToolbarButton>

        <Divider />

        {/* 텍스트 서식 */}
        <ToolbarButton onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} disabled={disabled} title="굵게">
          <Bold className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} disabled={disabled} title="기울임">
          <Italic className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')} disabled={disabled} title="밑줄">
          <UnderlineIcon className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')} disabled={disabled} title="취소선">
          <Strikethrough className="w-4 h-4" />
        </ToolbarButton>

        <Divider />

        {/* 정렬 */}
        <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('left').run()} active={editor.isActive({ textAlign: 'left' })} disabled={disabled} title="왼쪽 정렬">
          <AlignLeft className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('center').run()} active={editor.isActive({ textAlign: 'center' })} disabled={disabled} title="가운데 정렬">
          <AlignCenter className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('right').run()} active={editor.isActive({ textAlign: 'right' })} disabled={disabled} title="오른쪽 정렬">
          <AlignRight className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().setTextAlign('justify').run()} active={editor.isActive({ textAlign: 'justify' })} disabled={disabled} title="양쪽 정렬">
          <AlignJustify className="w-4 h-4" />
        </ToolbarButton>

        <Divider />

        {/* 목록 */}
        <ToolbarButton onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')} disabled={disabled} title="글머리 목록">
          <List className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')} disabled={disabled} title="번호 목록">
          <ListOrdered className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleTaskList().run()} active={editor.isActive('taskList')} disabled={disabled} title="할 일 목록">
          <ListChecks className="w-4 h-4" />
        </ToolbarButton>

        <Divider />

        {/* 인용구 / 구분선 */}
        <ToolbarButton onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive('blockquote')} disabled={disabled} title="인용구">
          <Quote className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().setHorizontalRule().run()} disabled={disabled} title="구분선">
          <Minus className="w-4 h-4" />
        </ToolbarButton>

        <Divider />

        {/* 코드 */}
        <ToolbarButton onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive('code')} disabled={disabled} title="인라인 코드">
          <Code className="w-4 h-4" />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive('codeBlock')} disabled={disabled} title="코드 블록">
          <Code2 className="w-4 h-4" />
        </ToolbarButton>

        <Divider />

        {/* 링크 / 이미지 / 테이블 */}
        <ToolbarButton onClick={handleLink} active={editor.isActive('link')} disabled={disabled} title="링크">
          <LinkIcon className="w-4 h-4" />
        </ToolbarButton>
        {!hideImageUpload && (
          <ToolbarButton onClick={() => fileInputRef.current?.click()} disabled={disabled} title="이미지 삽입">
            <ImageIcon className="w-4 h-4" />
          </ToolbarButton>
        )}
        <ToolbarButton onClick={handleTable} disabled={disabled} title="표 삽입 (3×3)">
          <TableIcon className="w-4 h-4" />
        </ToolbarButton>
      </div>

      {/* ── 편집 영역 ── */}
      <style>{`
        .tiptap-editor-wrapper .ProseMirror {
          min-height: ${height};
          padding: 0.75rem 1rem;
          outline: none;
          font-size: 0.9375rem;
          line-height: 1.7;
          color: #374151;
        }
        .tiptap-editor-wrapper .ProseMirror p.is-editor-empty:first-child::before {
          content: attr(data-placeholder);
          color: #9ca3af;
          pointer-events: none;
          float: left;
          height: 0;
        }
        .tiptap-editor-wrapper .ProseMirror h1 { font-size: 1.875rem; font-weight: 700; margin: 0.75rem 0 0.5rem; }
        .tiptap-editor-wrapper .ProseMirror h2 { font-size: 1.5rem;   font-weight: 700; margin: 0.75rem 0 0.5rem; }
        .tiptap-editor-wrapper .ProseMirror h3 { font-size: 1.25rem;  font-weight: 600; margin: 0.5rem 0 0.4rem; }
        .tiptap-editor-wrapper .ProseMirror h4 { font-size: 1.125rem; font-weight: 600; margin: 0.5rem 0 0.4rem; }
        .tiptap-editor-wrapper .ProseMirror p  { margin-bottom: 0.4rem; }
        .tiptap-editor-wrapper .ProseMirror strong { font-weight: 700; }
        .tiptap-editor-wrapper .ProseMirror em { font-style: italic; }
        .tiptap-editor-wrapper .ProseMirror u  { text-decoration: underline; }
        .tiptap-editor-wrapper .ProseMirror s  { text-decoration: line-through; }
        .tiptap-editor-wrapper .ProseMirror ul { list-style: disc;    padding-left: 1.5rem; margin: 0.4rem 0; }
        .tiptap-editor-wrapper .ProseMirror ol { list-style: decimal; padding-left: 1.5rem; margin: 0.4rem 0; }
        .tiptap-editor-wrapper .ProseMirror li > p { margin: 0; }
        /* 태스크 목록 */
        .tiptap-editor-wrapper .ProseMirror ul[data-type="taskList"] { list-style: none; padding-left: 0.25rem; }
        .tiptap-editor-wrapper .ProseMirror li[data-type="taskItem"] { display: flex; align-items: flex-start; gap: 0.4rem; }
        .tiptap-editor-wrapper .ProseMirror li[data-type="taskItem"] > label { margin-top: 0.3rem; }
        .tiptap-editor-wrapper .ProseMirror li[data-type="taskItem"] > div { flex: 1; }
        /* 인용구 */
        .tiptap-editor-wrapper .ProseMirror blockquote {
          border-left: 4px solid #d1d5db;
          padding: 0.5rem 0.75rem;
          margin: 0.75rem 0;
          background: #f9fafb;
          border-radius: 0 0.375rem 0.375rem 0;
          color: #6b7280;
          font-style: italic;
        }
        /* 코드 */
        .tiptap-editor-wrapper .ProseMirror pre {
          background: #1f2937; color: #e5e7eb;
          padding: 1rem; border-radius: 0.375rem;
          font-family: 'Courier New', monospace; font-size: 0.875em;
          overflow-x: auto; margin: 0.75rem 0;
        }
        .tiptap-editor-wrapper .ProseMirror code { background: #f3f4f6; padding: 0.125rem 0.375rem; border-radius: 0.25rem; font-family: 'Courier New', monospace; font-size: 0.875em; }
        .tiptap-editor-wrapper .ProseMirror pre code { background: none; padding: 0; }
        /* 구분선 */
        .tiptap-editor-wrapper .ProseMirror hr { border: none; border-top: 1px solid #e5e7eb; margin: 1rem 0; }
        /* 이미지 - text-align은 img 자체에 효과 없으므로 margin으로 정렬 처리 */
        .tiptap-editor-wrapper .ProseMirror img { max-width: 400px; height: auto; border-radius: 0.5rem; border: 1px solid #e5e7eb; margin: 0.5rem 0; display: block; }
        .tiptap-editor-wrapper .ProseMirror img[style*="text-align: center"] { margin-left: auto; margin-right: auto; }
        .tiptap-editor-wrapper .ProseMirror img[style*="text-align: right"]  { margin-left: auto; margin-right: 0; }
        .tiptap-editor-wrapper .ProseMirror img[style*="text-align: left"]   { margin-left: 0; margin-right: auto; }
        /* 테이블 */
        .tiptap-editor-wrapper .ProseMirror table { border-collapse: collapse; width: 100%; margin: 0.5rem 0; }
        .tiptap-editor-wrapper .ProseMirror th,
        .tiptap-editor-wrapper .ProseMirror td { border: 1px solid #e5e7eb; padding: 0.375rem 0.625rem; text-align: left; vertical-align: top; min-width: 60px; }
        .tiptap-editor-wrapper .ProseMirror th { background: #f9fafb; font-weight: 600; }
        .tiptap-editor-wrapper .ProseMirror .selectedCell { background: #eff6ff; }
        /* 링크 */
        .tiptap-editor-wrapper .ProseMirror a { color: #2563eb; text-decoration: underline; cursor: pointer; }
      `}</style>
      <EditorContent editor={editor} />
    </div>
  );
};

export default WysiwygEditor;
