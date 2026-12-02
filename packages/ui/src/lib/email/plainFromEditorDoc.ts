/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EditorDoc, EditorInlineNode } from '@template/ui/lib/email/emailEditorDocumentTypes';
import { fieldSource } from '@template/ui/lib/email/fieldSource';

const inlineNodeText = (node: EditorInlineNode): string => {
  if (node.type === 'text') return node.text;
  if (node.type === 'hardBreak') return ' ';
  if (node.type === 'emailField') return fieldSource(node.attrs);
  return node.attrs.raw;
};

export const plainFromEditorDoc = (doc: EditorDoc): string =>
  (doc.content ?? []).map((block) => (block.content ?? []).map(inlineNodeText).join('')).join(' ');
