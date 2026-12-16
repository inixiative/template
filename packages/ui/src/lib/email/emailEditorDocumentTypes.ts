/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses none
 */
export type EmailFieldAttrs = { expr: string; fallback: string | null };

export type EditorMark = { type: string; attrs?: Record<string, unknown> };

export type EditorInlineNode =
  | { type: 'text'; text: string; marks?: EditorMark[] }
  | { type: 'hardBreak' }
  | { type: 'emailField'; attrs: EmailFieldAttrs; marks?: EditorMark[] }
  | { type: 'emailRaw'; attrs: { raw: string }; marks?: EditorMark[] };

export type EditorDoc = {
  type: 'doc';
  content?: Array<{ type: string; content?: EditorInlineNode[] }>;
};
