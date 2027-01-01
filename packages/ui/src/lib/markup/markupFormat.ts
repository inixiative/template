/**
 * @atlas
 * @kind constant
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

export type MarkupInlineFormat = {
  id: string;
  label: string;
  glyph: string;
  shortcutKey?: string;
  before: string;
  after: string;
};

export type MarkupElementSpec = {
  id: string;
  label: string;
  glyph?: string;
  snippet: string;
  caretOffset?: number;
};

export const shortcutsFromInlineFormats = (
  formats: readonly MarkupInlineFormat[],
): readonly MarkupShortcut[] =>
  formats.flatMap((entry) =>
    entry.shortcutKey ? [{ key: entry.shortcutKey, before: entry.before, after: entry.after }] : [],
  );
