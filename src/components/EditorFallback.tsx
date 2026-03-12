/**
 * WysiwygEditor 오류 시 대체 에디터 (textarea)
 */
import React from 'react';

interface EditorFallbackProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  height?: string;
  disabled?: boolean;
}

const EditorFallback: React.FC<EditorFallbackProps> = ({
  value,
  onChange,
  placeholder = '내용을 입력하세요.',
  height = '240px',
  disabled = false,
}) => (
  <textarea
    value={value}
    onChange={(e) => onChange(e.target.value)}
    placeholder={placeholder}
    disabled={disabled}
    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-water-blue-500 focus:border-transparent outline-none resize-y min-h-[120px]"
    style={{ height }}
  />
);

export default EditorFallback;
