/**
 * HTML/마크다운을 순수 텍스트로 변환 (미리보기용)
 */
export function stripHtmlAndMarkdown(content: string): string {
  if (!content?.trim()) return '';

  let text = content;

  // HTML 태그 제거
  text = text.replace(/<[^>]+>/g, ' ');

  // 마크다운 이미지 ![alt](url) -> alt 또는 빈 문자열
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1');

  // 마크다운 링크 [text](url) -> text
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

  // 볼드/이탤릭 **text** __text__ *text* _text_
  text = text.replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1');
  text = text.replace(/_{1,2}([^_]+)_{1,2}/g, '$1');

  // 취소선 ~~text~~
  text = text.replace(/~~([^~]+)~~/g, '$1');

  // 헤딩 # ## ### 등
  text = text.replace(/^#{1,6}\s+/gm, '');

  // 인라인 코드 `code`
  text = text.replace(/`([^`]+)`/g, '$1');

  // HTML 엔티티 디코딩
  text = text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  // 연속 공백/줄바꿈 정리
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}
