/**
 * 이슈 설명 렌더러
 * - Tiptap getHTML() 출력 렌더링
 * - 기존 Toast UI HTML 하위 호환
 * - DOMPurify로 XSS 방어
 */
import React from 'react';
import DOMPurify from 'dompurify';
import { ZoomIn } from 'lucide-react';

// HTML 여부 판별 (기존 Toast UI·에디터 strong/em/a 등 포함)
const isHtmlContent = (content: string): boolean =>
  /<\s*(p|div|h[1-6]|span|img|br|ul|ol|li|blockquote|pre|code|table|tr|td|th|strong|b|em|a|hr|u|s|del)\b/i.test(
    content
  );

// style 속성: text-align 값만 허용 (XSS 방어)
const styleHook = (_node: unknown, data: { attrName?: string; attrValue?: string }) => {
  if (data.attrName === 'style') {
    const match = data.attrValue?.match(/text-align\s*:\s*(left|center|right|justify)\s*;?/i);
    data.attrValue = match ? `text-align: ${match[1].toLowerCase()}` : '';
  }
};

const SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    'p', 'div', 'span',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'br', 'hr',
    'img', 'a',
    'strong', 'em', 'u', 's', 'del',
    'ul', 'ol', 'li',
    'input',        // 태스크 목록 체크박스
    'label',        // 태스크 목록 레이블
    'blockquote',
    'pre', 'code',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  ],
  ALLOWED_ATTR: [
    'href', 'src', 'alt', 'title', 'class', 'style', 'target', 'rel',
    'type', 'checked', 'disabled',           // 체크박스
    'colspan', 'rowspan',                     // 테이블 셀 병합
    'data-type', 'data-checked',              // Tiptap 태스크 목록
    'data-task', 'data-task-completed',       // 기존 Toast UI 태스크 목록 하위 호환
  ],
};

const sanitizeHtml = (html: string): string => {
  DOMPurify.addHook('uponSanitizeAttribute', styleHook);
  try {
    return DOMPurify.sanitize(html, SANITIZE_CONFIG);
  } finally {
    DOMPurify.removeHook('uponSanitizeAttribute');
  }
};

interface DescriptionRendererProps {
  content: string;
  onImageClick?: (src: string) => void;
  /** true: 작은 공간용 (이미지 max-width 280px) */
  compact?: boolean;
}

const DescriptionRenderer: React.FC<DescriptionRendererProps> = ({ content, onImageClick, compact = false }) => {
  if (!content?.trim()) return null;

  const imgMaxW = compact ? '280px' : '400px';

  if (isHtmlContent(content)) {
    const sanitized = sanitizeHtml(content);
    return (
      <>
        <style>{`
          /* ── 기본 ── */
          .desc-content { font-size: 0.9375rem; line-height: 1.7; color: #374151; word-break: break-word; }

          /* 비로그인 이슈: 백엔드가 붙인 신고자 정보 블록 (guest-reporter-meta) */
          .desc-content .guest-reporter-meta { margin-bottom: 1rem; line-height: 1.6; }

          /* ── 단락 ── */
          .desc-content p { margin-bottom: 0.5rem; }
          .desc-content p:last-child { margin-bottom: 0; }

          /* ── 헤딩 ── */
          .desc-content h1 { font-size: 1.875rem; font-weight: 700; line-height: 1.3; margin: 0.75rem 0 0.5rem; font-style: normal; }
          .desc-content h2 { font-size: 1.5rem;   font-weight: 700; line-height: 1.3; margin: 0.75rem 0 0.5rem; font-style: normal; }
          .desc-content h3 { font-size: 1.25rem;  font-weight: 600; line-height: 1.4; margin: 0.5rem  0 0.4rem; font-style: normal; }
          .desc-content h4 { font-size: 1.125rem; font-weight: 600; line-height: 1.4; margin: 0.5rem  0 0.4rem; font-style: normal; }
          .desc-content h5 { font-size: 1rem;     font-weight: 600; margin: 0.4rem 0; font-style: normal; }
          .desc-content h6 { font-size: 0.875rem; font-weight: 600; margin: 0.4rem 0; font-style: normal; }

          /* ── 텍스트 서식 ── */
          .desc-content strong { font-weight: 700; }
          .desc-content em { font-style: italic; }
          .desc-content s, .desc-content del { text-decoration: line-through; }
          .desc-content u { text-decoration: underline; }
          .desc-content a { color: #2563eb; text-decoration: underline; }
          .desc-content a:hover { color: #1d4ed8; }
          .desc-content hr { border: none; border-top: 1px solid #e5e7eb; margin: 1rem 0; }

          /* ── 인용구 ── */
          .desc-content blockquote {
            border-left: 4px solid #d1d5db;
            padding: 0.5rem 0.75rem;
            margin: 0.75rem 0;
            background: #f9fafb;
            border-radius: 0 0.375rem 0.375rem 0;
            color: #6b7280;
            font-style: italic;
            quotes: none;
          }
          .desc-content blockquote::before,
          .desc-content blockquote::after { content: none; }
          .desc-content blockquote p { margin: 0; }

          /* ── 코드 ── */
          .desc-content pre {
            background: #1f2937; color: #e5e7eb;
            padding: 1rem; border-radius: 0.375rem;
            font-family: 'Courier New', Courier, monospace;
            font-size: 0.875em; line-height: 1.6;
            overflow-x: auto; margin: 0.75rem 0;
          }
          .desc-content pre code { background: none; padding: 0; border-radius: 0; color: inherit; font-size: inherit; }
          .desc-content code {
            background: #f3f4f6; padding: 0.125rem 0.375rem;
            border-radius: 0.25rem; font-family: 'Courier New', Courier, monospace;
            font-size: 0.875em; color: #374151;
          }

          /* ── 리스트 ── */
          .desc-content ul { list-style: disc;    padding-left: 1.5rem; margin: 0.5rem 0; }
          .desc-content ol { list-style: decimal; padding-left: 1.5rem; margin: 0.5rem 0; }
          .desc-content li { margin-bottom: 0.25rem; }
          .desc-content li > p { margin: 0; }

          /* ── 태스크 목록 (Tiptap: data-type="taskList") ── */
          .desc-content ul[data-type="taskList"],
          .desc-content ul[data-task] { list-style: none; padding-left: 0.25rem; }
          .desc-content li[data-type="taskItem"],
          .desc-content li.task-list-item,
          .desc-content li:has(> label > input[type="checkbox"]),
          .desc-content li:has(> input[type="checkbox"]) {
            display: flex; align-items: flex-start; gap: 0.4rem; padding: 0.1rem 0;
          }
          .desc-content li[data-type="taskItem"] > label,
          .desc-content li input[type="checkbox"] { margin-top: 0.3rem; flex-shrink: 0; cursor: default; }
          .desc-content li[data-type="taskItem"] > div { flex: 1; }
          .desc-content li[data-type="taskItem"] > div > p { margin: 0; }

          /* ── 리스트 텍스트 정렬 시 마커도 함께 이동 ── */
          .desc-content ul li:has(> p[style*="text-align: center"]),
          .desc-content ol li:has(> p[style*="text-align: center"]) { list-style-position: inside; text-align: center; }
          .desc-content ul li:has(> p[style*="text-align: center"]) > p,
          .desc-content ol li:has(> p[style*="text-align: center"]) > p { display: inline; margin: 0; }
          .desc-content ul li:has(> p[style*="text-align: right"]),
          .desc-content ol li:has(> p[style*="text-align: right"]) { list-style-position: inside; text-align: right; }
          .desc-content ul li:has(> p[style*="text-align: right"]) > p,
          .desc-content ol li:has(> p[style*="text-align: right"]) > p { display: inline; margin: 0; }

          /* ── 이미지 ── */
          .desc-content img {
            max-width: ${imgMaxW}; height: auto;
            border-radius: 0.5rem; border: 1px solid #e5e7eb;
            margin: 0.5rem 0; cursor: pointer;
            display: block;
          }
          /* Tiptap: text-align이 img 태그에 직접 적용 → margin으로 시각적 정렬 */
          .desc-content img[style*="text-align: center"] { margin-left: auto; margin-right: auto; }
          .desc-content img[style*="text-align: right"]  { margin-left: auto; margin-right: 0; }
          .desc-content img[style*="text-align: left"]   { margin-left: 0; margin-right: auto; }
          /* Toast UI 하위 호환: text-align이 부모 p에 적용된 경우 */
          .desc-content p[style*="text-align: center"] img { margin-left: auto; margin-right: auto; }
          .desc-content p[style*="text-align: right"]  img { margin-left: auto; margin-right: 0; }

          /* ── 테이블 ── */
          .desc-content table { border-collapse: collapse; width: 100%; margin: 0.5rem 0; }
          .desc-content th,
          .desc-content td { border: 1px solid #e5e7eb; padding: 0.375rem 0.625rem; text-align: left; vertical-align: top; }
          .desc-content th { background: #f9fafb; font-weight: 600; }
        `}</style>
        <div
          className="desc-content max-w-none"
          dangerouslySetInnerHTML={{ __html: sanitized }}
          onClick={(e) => {
            const target = e.target as HTMLElement;
            if (target.tagName === 'IMG' && target.getAttribute('src') && onImageClick) {
              onImageClick(target.getAttribute('src')!);
            }
          }}
        />
      </>
    );
  }

  // 순수 마크다운 데이터 (레거시 대응 - 단순 텍스트로 표시)
  return (
    <pre className="whitespace-pre-wrap text-sm text-gray-700 font-sans leading-relaxed">
      {content}
    </pre>
  );
};

export default DescriptionRenderer;
