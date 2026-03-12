/**
 * 이슈 설명 렌더러 - 마크다운 또는 HTML 지원
 * HTML일 경우 정렬(text-align) 등 서식 유지
 */
import React from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import DOMPurify from 'dompurify';
import { ZoomIn } from 'lucide-react';

const isHtmlContent = (content: string): boolean =>
  /<\s*(p|div|h[1-6]|span|img|br|ul|ol|li|blockquote|pre|code|table|tr|td|th)\b/i.test(content);

const styleHook = (_node: unknown, data: { attrName?: string; attrValue?: string }) => {
  if (data.attrName === 'style') {
    const match = data.attrValue?.match(/text-align\s*:\s*(left|center|right|justify)\s*;?/i);
    data.attrValue = match ? `text-align: ${match[1].toLowerCase()}` : '';
  }
};

const SANITIZE_CONFIG = {
  ALLOWED_TAGS: ['p', 'div', 'span', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'br', 'img', 'a', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr'],
  ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'style', 'target', 'rel'],
};

/** text-align만 허용하는 DOMPurify */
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
  /** true: 회의 안건 등 작은 공간용 (이미지 max 280px) */
  compact?: boolean;
}

const DescriptionRenderer: React.FC<DescriptionRendererProps> = ({ content, onImageClick, compact = false }) => {
  if (!content?.trim()) return null;

  const imgMaxWClass = compact ? '[&_img]:max-w-[280px]' : '[&_img]:max-w-[400px]';

  if (isHtmlContent(content)) {
    const sanitized = sanitizeHtml(content);
    return (
      <>
        <style>{`
          .description-html-content p[style*="text-align: center"] img,
          .description-html-content p[style*="text-align:center"] img {
            display: block;
            margin-left: auto;
            margin-right: auto;
          }
          .description-html-content p[style*="text-align: right"] img,
          .description-html-content p[style*="text-align:right"] img {
            display: block;
            margin-left: auto;
            margin-right: 0;
          }
        `}</style>
      <div
        className={`prose prose-sm max-w-none description-html-content [&_p]:mb-2 [&_p:last-child]:mb-0 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_pre]:bg-gray-100 [&_pre]:p-3 [&_pre]:rounded [&_code]:bg-gray-100 [&_code]:px-1 [&_code]:rounded [&_img]:rounded-lg [&_img]:border [&_img]:border-gray-200 [&_img]:my-2 [&_img]:cursor-pointer ${imgMaxWClass}`}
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

  return (
    <ReactMarkdown
      rehypePlugins={[rehypeSanitize]}
      components={{
        img: ({ src, alt, ...props }) => (
          <span
            className={`inline-block ${compact ? 'max-w-[280px]' : 'max-w-[400px]'} cursor-pointer group`}
            onClick={() => src && onImageClick?.(src)}
          >
            <img
              src={src}
              alt={alt ?? ''}
              className="max-w-full h-auto rounded-lg border border-gray-200 hover:opacity-90 transition-opacity"
              {...props}
            />
            {onImageClick && (
              <span className="flex items-center gap-1 mt-1 text-xs text-gray-500 group-hover:text-water-blue-600">
                <ZoomIn className="w-3.5 h-3.5" />
                클릭 시 원본 크기
              </span>
            )}
          </span>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  );
};

export default DescriptionRenderer;
