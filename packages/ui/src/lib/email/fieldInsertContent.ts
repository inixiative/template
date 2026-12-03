/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EditorInlineNode } from '@template/ui/lib/email/emailEditorDocumentTypes';

type EdgeNode = { isText: boolean; text?: string | null } | null;

export type FieldInsertState = {
  selection: { to: number; $to: { nodeBefore: EdgeNode; nodeAfter: EdgeNode } };
};

const WORD = /[\p{L}\p{N}]/u;
const TOUCHES = /[\p{L}\p{N}\p{P}]/u;
const SPACE: EditorInlineNode = { type: 'text', text: ' ' };

const edgeCharacter = (node: EdgeNode, side: 'last' | 'first') => {
  if (!node) return '';
  if (!node.isText) return 'x';
  const text = node.text ?? '';
  return (side === 'last' ? text.at(-1) : text[0]) ?? '';
};

export const fieldInsertContent = (state: FieldInsertState, expr: string): EditorInlineNode[] => {
  const before = edgeCharacter(state.selection.$to.nodeBefore, 'last');
  const after = edgeCharacter(state.selection.$to.nodeAfter, 'first');
  return [
    ...(TOUCHES.test(before) ? [SPACE] : []),
    { type: 'emailField', attrs: { expr, fallback: null } } as const,
    ...(after === '' || WORD.test(after) ? [SPACE] : []),
  ];
};
