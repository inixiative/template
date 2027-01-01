/**
 * @atlas
 * @kind type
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

export type MarkupInlineMark = {
  id: string;
  label: string;
  glyph: string;
  shortcutKey?: string;
  before: string;
  after: string;
  emptyPlaceholder?: string;
};

export type MarkupBlockElement = {
  id: string;
  label: string;
  glyph?: string;
  snippet: string;
  caretOffset?: number;
};

export type MarkupPalette = {
  readonly label: string;
  readonly inlineMarks: readonly MarkupInlineMark[];
  readonly blockElements: readonly MarkupBlockElement[];
};
