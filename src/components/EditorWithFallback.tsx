/**
 * WysiwygEditor + 에러 시 textarea 대체
 */
import React, { Component, type ReactNode } from 'react';
import WysiwygEditor from './WysiwygEditor';
import EditorFallback from './EditorFallback';

interface EditorWithFallbackProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  height?: string;
  disabled?: boolean;
  hideImageUpload?: boolean;
}

interface State {
  hasError: boolean;
}

class EditorWithFallback extends Component<EditorWithFallbackProps, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('WysiwygEditor 오류:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <EditorFallback
          value={this.props.value}
          onChange={this.props.onChange}
          placeholder={this.props.placeholder}
          height={this.props.height}
          disabled={this.props.disabled}
        />
      );
    }
    return (
      <WysiwygEditor
        value={this.props.value}
        onChange={this.props.onChange}
        placeholder={this.props.placeholder}
        height={this.props.height}
        disabled={this.props.disabled}
        hideImageUpload={this.props.hideImageUpload}
      />
    );
  }
}

export default EditorWithFallback;
