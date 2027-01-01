/**
 * @atlas
 * @kind constant
 * @partOf primitive:ui
 * @uses none
 */
import {
  type MarkupBlockElement,
  MarkupFormat,
  type MarkupInlineMark,
} from '@template/ui/lib/markup/markupFormat';

export const MARKDOWN_INLINE_MARKS: readonly MarkupInlineMark[] = [
  { id: 'markdown-bold', label: 'Bold', glyph: 'B', shortcutKey: 'b', before: '**', after: '**' },
  { id: 'markdown-italic', label: 'Italic', glyph: 'I', shortcutKey: 'i', before: '*', after: '*' },
  { id: 'markdown-code', label: 'Code', glyph: '`', before: '`', after: '`' },
  { id: 'markdown-link', label: 'Link', glyph: '[]', before: '[', after: '](https://)' },
];

export const MARKDOWN_BLOCK_ELEMENTS: readonly MarkupBlockElement[] = [
  { id: 'markdown-heading', label: 'Heading', glyph: 'H2', snippet: '## ' },
  { id: 'markdown-list', label: 'List', glyph: '-', snippet: '- ' },
  { id: 'markdown-quote', label: 'Quote', glyph: '>', snippet: '> ' },
  { id: 'markdown-divider', label: 'Divider', glyph: '---', snippet: '\n---\n' },
];

export const MARKDOWN_PALETTE_SPEC = {
  id: MarkupFormat.markdown,
  label: 'Markdown',
  inlineMarks: MARKDOWN_INLINE_MARKS,
  blockElements: MARKDOWN_BLOCK_ELEMENTS,
} as const;
