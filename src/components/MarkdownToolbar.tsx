/**
 * 이슈 본문 작성 시 Markdown 문법 삽입
 */
import React, { useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Strikethrough,
  Quote,
  Minus,
  Link as LinkIcon,
  List,
  ListOrdered,
  Code,
  Type,
  ChevronDown,
} from 'lucide-react';

export interface MarkdownToolbarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

const insertAtCursor = (
  textarea: HTMLTextAreaElement,
  value: string,
  onChange: (v: string) => void,
  before: string,
  after: string = ''
) => {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const selected = value.slice(start, end);
  const newText = value.slice(0, start) + before + selected + after + value.slice(end);
  onChange(newText);
  setTimeout(() => {
    textarea.focus();
    const newPos = start + before.length + selected.length + after.length;
    textarea.setSelectionRange(newPos, newPos);
  }, 0);
};

const insertBlock = (
  textarea: HTMLTextAreaElement,
  value: string,
  onChange: (v: string) => void,
  prefix: string,
  suffix: string = ''
) => {
  const start = textarea.selectionStart;
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const before = value.slice(0, lineStart);
  const after = value.slice(lineStart);
  const newText = before + prefix + after + suffix;
  onChange(newText);
  setTimeout(() => {
    textarea.focus();
    const newPos = lineStart + prefix.length;
    textarea.setSelectionRange(newPos, newPos);
  }, 0);
};

const MarkdownToolbar: React.FC<MarkdownToolbarProps> = ({
  value,
  onChange,
  placeholder = '내용을 입력하세요.',
  className = '',
  disabled = false,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [showBodyMenu, setShowBodyMenu] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const linkInputRef = useRef<HTMLInputElement>(null);

  const exec = (before: string, after: string = '') => {
    const ta = textareaRef.current;
    if (!ta || disabled) return;
    insertAtCursor(ta, value, onChange, before, after);
    setShowBodyMenu(false);
  };

  const execBlock = (prefix: string, suffix: string = '') => {
    const ta = textareaRef.current;
    if (!ta || disabled) return;
    insertBlock(ta, value, onChange, prefix, suffix);
    setShowBodyMenu(false);
  };

  const handleLinkInsert = () => {
    const ta = textareaRef.current;
    if (!ta || disabled) return;
    const text = linkText.trim() || '링크';
    const url = linkUrl.trim() || 'https://';
    insertAtCursor(ta, value, onChange, `[${text}](`, `${url})`);
    setShowLinkModal(false);
    setLinkText('');
    setLinkUrl('');
  };

  const bodyOptions = [
    { label: '제목 1', prefix: '# ', after: '\n' },
    { label: '제목 2', prefix: '## ', after: '\n' },
    { label: '제목 3', prefix: '### ', after: '\n' },
    { label: '본문', prefix: '', after: '' },
  ];

  return (
    <div className={`border border-gray-300 rounded-lg overflow-hidden bg-white ${className}`}>
      {/* 상단 툴바 - 콘텐츠 삽입 */}
      <div className="flex flex-wrap items-center gap-0.5 p-2 border-b border-gray-200 bg-gray-50">
        {/* 본문 스타일 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowBodyMenu(!showBodyMenu)}
            disabled={disabled}
            className="flex items-center gap-1 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
          >
            <Type className="w-4 h-4" />
            <span>본문</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          {showBodyMenu && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setShowBodyMenu(false)}
                aria-hidden
              />
              <div className="absolute left-0 top-full mt-1 py-1 bg-white border border-gray-200 rounded-lg shadow-lg z-20 min-w-[120px]">
                {bodyOptions.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      if (opt.prefix || opt.after) {
                        execBlock(opt.prefix, opt.after);
                      }
                      setShowBodyMenu(false);
                    }}
                    className="w-full px-4 py-2 text-left text-sm hover:bg-gray-100"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* 인용구 */}
        <button
          type="button"
          onClick={() => execBlock('> ')}
          disabled={disabled}
          className="p-1.5 text-gray-600 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
          title="인용구"
        >
          <Quote className="w-4 h-4" />
        </button>

        {/* 구분선 */}
        <button
          type="button"
          onClick={() => execBlock('\n---\n')}
          disabled={disabled}
          className="p-1.5 text-gray-600 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
          title="구분선"
        >
          <Minus className="w-4 h-4" />
        </button>

        {/* 링크 */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowLinkModal(true)}
            disabled={disabled}
            className="p-1.5 text-gray-600 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
            title="링크"
          >
            <LinkIcon className="w-4 h-4" />
          </button>
          {showLinkModal && (
            <div className="absolute left-0 top-full mt-1 p-3 bg-white border border-gray-200 rounded-lg shadow-lg z-20 w-72">
              <input
                ref={linkInputRef}
                type="text"
                placeholder="링크 텍스트"
                value={linkText}
                onChange={(e) => setLinkText(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm mb-2"
              />
              <input
                type="text"
                placeholder="URL (https://...)"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded text-sm mb-3"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleLinkInsert}
                  className="flex-1 px-3 py-1.5 bg-water-blue-600 text-white rounded text-sm hover:bg-water-blue-700"
                >
                  삽입
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowLinkModal(false);
                    setLinkText('');
                    setLinkUrl('');
                  }}
                  className="px-3 py-1.5 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300"
                >
                  취소
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 소스코드 */}
        <button
          type="button"
          onClick={() => exec('```\n', '\n```')}
          disabled={disabled}
          className="p-1.5 text-gray-600 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
          title="소스코드"
        >
          <Code className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-gray-300 mx-1" />

        {/* 불릿 목록 */}
        <button
          type="button"
          onClick={() => execBlock('- ')}
          disabled={disabled}
          className="p-1.5 text-gray-600 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
          title="불릿 목록"
        >
          <List className="w-4 h-4" />
        </button>

        {/* 번호 목록 */}
        <button
          type="button"
          onClick={() => execBlock('1. ')}
          disabled={disabled}
          className="p-1.5 text-gray-600 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
          title="번호 목록"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
      </div>

      {/* 하단 툴바 - 텍스트 서식 */}
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-gray-200 bg-gray-50/80">
        <button
          type="button"
          onClick={() => exec('**', '**')}
          disabled={disabled}
          className="p-1.5 font-bold text-gray-700 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
          title="굵게"
        >
          B
        </button>
        <button
          type="button"
          onClick={() => exec('*', '*')}
          disabled={disabled}
          className="p-1.5 italic text-gray-700 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
          title="기울임"
        >
          I
        </button>
        <button
          type="button"
          onClick={() => exec('~~', '~~')}
          disabled={disabled}
          className="p-1.5 text-gray-700 hover:bg-gray-200 rounded transition-colors disabled:opacity-50 line-through"
          title="취소선"
        >
          <Strikethrough className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => exec('`', '`')}
          disabled={disabled}
          className="p-1.5 font-mono text-sm text-gray-700 hover:bg-gray-200 rounded transition-colors disabled:opacity-50"
          title="인라인 코드"
        >
          {'</>'}
        </button>
      </div>

      {/* 입력 영역 */}
      <textarea
        ref={textareaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        rows={8}
        className="w-full px-4 py-3 border-0 focus:ring-0 focus:outline-none resize-none text-gray-800 placeholder-gray-400 min-h-[200px]"
      />
    </div>
  );
};

export default MarkdownToolbar;
