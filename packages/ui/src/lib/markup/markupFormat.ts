/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
export const MarkupFormat = {
  mjml: 'mjml',
  markdown: 'markdown',
  html: 'html',
  plainText: 'plainText',
} as const;

export type MarkupFormat = (typeof MarkupFormat)[keyof typeof MarkupFormat];

export type MarkupShortcut = {
  key: string;
  before: string;
  after: string;
  emptyPlaceholder?: string;
};

export type MarkupInlineMark = {
  id: string;
  label: string;
  glyph: string;
  shortcutKey?: string;
  before: string;
  after: string;
};

export type MarkupBlockElement = {
  id: string;
  label: string;
  glyph?: string;
  snippet: string;
  caretOffset?: number;
};

export const shortcutsFromInlineMarks = (
  marks: readonly MarkupInlineMark[],
): readonly MarkupShortcut[] =>
  marks.flatMap((entry) =>
    entry.shortcutKey ? [{ key: entry.shortcutKey, before: entry.before, after: entry.after }] : [],
  );
