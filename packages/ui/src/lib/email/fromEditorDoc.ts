/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type {
  EditorDoc,
  EditorInlineNode,
  EditorMark,
} from '@template/ui/lib/email/emailEditorDocumentTypes';
import { EMAIL_EDITOR_PARAGRAPH_STYLE } from '@template/ui/lib/email/emailEditorParagraphStyle';
import { fieldSource } from '@template/ui/lib/email/fieldSource';
import { escape as escapeHtml } from 'lodash-es';

const wrapInMark = (html: string, mark: EditorMark): string => {
  if (mark.type === 'bold') return `<strong>${html}</strong>`;
  if (mark.type === 'italic') return `<em>${html}</em>`;
  if (mark.type === 'link')
    return `<a href="${escapeHtml(String(mark.attrs?.href ?? ''))}">${html}</a>`;
  return html;
};

const withMarks = (source: string, marks: EditorMark[] = []) => marks.reduce(wrapInMark, source);

const inlineNodeHtml = (node: EditorInlineNode): string => {
  if (node.type === 'text') return withMarks(escapeHtml(node.text), node.marks);
  if (node.type === 'hardBreak') return '<br />';
  if (node.type === 'emailField') return withMarks(fieldSource(node.attrs), node.marks);
  return withMarks(node.attrs.raw, node.marks);
};

export const fromEditorDoc = (
  doc: EditorDoc,
  { isHeading = false, isWrapped = false }: { isHeading?: boolean; isWrapped?: boolean } = {},
): string => {
  const paragraphs = (doc.content ?? []).map((block) =>
    (block.content ?? []).map(inlineNodeHtml).join(''),
  );
  if (isHeading) return paragraphs.join('<br />');
  if (paragraphs.length <= 1 && !isWrapped) return paragraphs[0] ?? '';
  return paragraphs
    .map((paragraph) => `<p style="${EMAIL_EDITOR_PARAGRAPH_STYLE}">${paragraph}</p>`)
    .join('');
};
