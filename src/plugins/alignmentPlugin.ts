/**
 * Toast UI Editor 정렬 플러그인
 * ProseMirror setNodeMarkup으로 paragraph/heading/blockquote에 text-align 적용
 * 이미지는 paragraph 안의 inline 노드이므로 부모 블록 정렬 시 함께 정렬됨
 */
import type { EditorState } from 'prosemirror-state';
import type { Transaction } from 'prosemirror-state';
import type { PluginInfo } from '@toast-ui/editor';

type AlignValue = 'left' | 'center' | 'right' | 'justify';

const ALIGNABLE_NODES = ['paragraph', 'heading', 'blockquote'];

function applyAlignToNode(
  tr: Transaction,
  node: { attrs: Record<string, unknown>; type: { name: string }; isBlock: boolean },
  pos: number,
  align: AlignValue
): boolean {
  if (!node.isBlock || !ALIGNABLE_NODES.includes(node.type.name)) return false;
  const attrs = { ...node.attrs };
  const htmlAttrs =
    typeof attrs.htmlAttrs === 'object' && attrs.htmlAttrs !== null
      ? { ...attrs.htmlAttrs }
      : {};
  htmlAttrs.style = mergeTextAlign(htmlAttrs.style, align);
  attrs.htmlAttrs = htmlAttrs;
  tr.setNodeMarkup(pos, null, attrs);
  return true;
}

function setAlignment(
  state: EditorState,
  dispatch: (tr: Transaction) => void,
  align: AlignValue
): boolean {
  try {
    const { from, to } = state.selection;
    const tr = state.tr;
    const modifiedPositions = new Set<number>();

    state.doc.nodesBetween(from, to, (node, pos) => {
      if (applyAlignToNode(tr, node, pos, align)) modifiedPositions.add(pos);
    });

    // 선택 영역에 블록이 없으면(예: 이미지만 선택) 부모 블록에 정렬 적용
    if (modifiedPositions.size === 0) {
      const $from = state.selection.$from;
      for (let d = $from.depth; d > 0; d--) {
        const node = $from.node(d);
        const pos = $from.before(d);
        if (applyAlignToNode(tr, node, pos, align)) {
          modifiedPositions.add(pos);
          break;
        }
      }
    }

    if (modifiedPositions.size > 0 && dispatch) dispatch(tr);
    return modifiedPositions.size > 0;
  } catch {
    return false;
  }
}

function mergeTextAlign(existingStyle: string | null | undefined, align: AlignValue): string {
  if (!existingStyle?.trim()) return `text-align: ${align}`;
  const parts = existingStyle
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p && !p.toLowerCase().startsWith('text-align:'));
  parts.push(`text-align: ${align}`);
  return parts.join('; ');
}

export function alignmentPlugin(): PluginInfo {
  return {
    wysiwygCommands: {
      alignLeft: (_payload, state, dispatch) => setAlignment(state, dispatch, 'left'),
      alignCenter: (_payload, state, dispatch) => setAlignment(state, dispatch, 'center'),
      alignRight: (_payload, state, dispatch) => setAlignment(state, dispatch, 'right'),
      alignJustify: (_payload, state, dispatch) => setAlignment(state, dispatch, 'justify'),
    },
  };
}
