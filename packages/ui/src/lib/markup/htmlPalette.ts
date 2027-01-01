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

export const HTML_INLINE_MARKS: readonly MarkupInlineMark[] = [
  {
    id: 'html-bold',
    label: 'Bold',
    glyph: 'B',
    shortcutKey: 'b',
    before: '<strong>',
    after: '</strong>',
  },
  {
    id: 'html-italic',
    label: 'Italic',
    glyph: 'I',
    shortcutKey: 'i',
    before: '<em>',
    after: '</em>',
  },
  { id: 'html-code', label: 'Code', glyph: '</>', before: '<code>', after: '</code>' },
  { id: 'html-link', label: 'Link', glyph: '<a>', before: '<a href="">', after: '</a>' },
];

export const HTML_BLOCK_ELEMENTS: readonly MarkupBlockElement[] = [
  {
    id: 'html-paragraph',
    label: 'Paragraph',
    glyph: 'P',
    snippet: '<p></p>',
    caretOffset: '<p>'.length,
  },
  {
    id: 'html-heading',
    label: 'Heading',
    glyph: 'H2',
    snippet: '<h2></h2>',
    caretOffset: '<h2>'.length,
  },
  {
    id: 'html-list',
    label: 'List',
    glyph: '<ul>',
    snippet: '<ul>\n  <li></li>\n</ul>',
    caretOffset: '<ul>\n  <li>'.length,
  },
  { id: 'html-divider', label: 'Divider', glyph: '<hr>', snippet: '<hr />' },
];

export const HTML_PALETTE_SPEC = {
  id: MarkupFormat.html,
  label: 'HTML',
  inlineMarks: HTML_INLINE_MARKS,
  blockElements: HTML_BLOCK_ELEMENTS,
} as const;
