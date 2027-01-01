/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses primitive:ui
 */
import { locateMjmlParentAt } from '@template/email/render/locate/locateMjmlParentAt';
import { canNestMjml, MJML_INLINE_TEXT_PARENTS } from '@template/email/render/mjmlNesting';
import type { MarkupSelection } from '@template/ui/hooks/useMarkupEditorSelection';
import { HTML_INLINE_MARKS } from '@template/ui/lib/markup/htmlPalette';
import type { MarkupBlockElement, MarkupPalette } from '@template/ui/lib/markup/markupFormat';

const COLUMN = `<mj-column>
  <mj-text>Text</mj-text>
</mj-column>`;

const SECTION = `<mj-section>
  <mj-column>
    <mj-text>Text</mj-text>
  </mj-column>
</mj-section>`;

export const MJML_BLOCK_ELEMENTS: readonly MarkupBlockElement[] = [
  {
    id: 'mj-section',
    label: 'Section',
    snippet: SECTION,
    caretOffset: SECTION.indexOf('Text'),
  },
  {
    id: 'mj-column',
    label: 'Column',
    snippet: COLUMN,
    caretOffset: COLUMN.indexOf('Text'),
  },
  {
    id: 'mj-text',
    label: 'Text',
    snippet: '<mj-text></mj-text>',
    caretOffset: '<mj-text>'.length,
  },
  {
    id: 'mj-button',
    label: 'Button',
    snippet: '<mj-button href="#">Click</mj-button>',
    caretOffset: '<mj-button href="'.length,
  },
  {
    id: 'mj-image',
    label: 'Image',
    snippet: '<mj-image src="" alt="" />',
    caretOffset: '<mj-image src="'.length,
  },
  { id: 'mj-divider', label: 'Divider', snippet: '<mj-divider />' },
  { id: 'mj-spacer', label: 'Spacer', snippet: '<mj-spacer height="20px" />' },
  {
    id: 'mj-social',
    label: 'Social',
    snippet: '<mj-social>\n  <mj-social-element name="linkedin" />\n</mj-social>',
  },
];

export const mjmlPaletteAt = (selection?: MarkupSelection): MarkupPalette => {
  const parent = selection ? locateMjmlParentAt(selection.value, selection.from) : null;
  return {
    label: 'MJML',
    inlineMarks: parent !== null && MJML_INLINE_TEXT_PARENTS.has(parent) ? HTML_INLINE_MARKS : [],
    blockElements: MJML_BLOCK_ELEMENTS.filter((element) => canNestMjml(parent, element.id)),
  };
};
