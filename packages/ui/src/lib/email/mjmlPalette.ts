/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { canNestMjml, MJML_INLINE_TEXT_PARENTS } from '@template/email/render/authoring';
import type { EditorPaletteGroup } from '@template/ui/components/primitives/EditorPalette';
import type { MarkupEditorHandle } from '@template/ui/hooks/useMarkupEditorSelection';
import { HTML_INLINE_MARKS } from '@template/ui/lib/markup/htmlPalette';
import {
  type MarkupBlockElement,
  MarkupFormat,
  type MarkupShortcut,
  shortcutsFromInlineMarks,
} from '@template/ui/lib/markup/markupFormat';
import { blockElementItems, inlineMarkItems } from '@template/ui/lib/markup/markupPaletteItems';
import type { RefObject } from 'react';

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

const MJML_INLINE_SHORTCUTS: readonly MarkupShortcut[] =
  shortcutsFromInlineMarks(HTML_INLINE_MARKS);

export const mjmlShortcutsFor = (mjmlParent: string | null): readonly MarkupShortcut[] =>
  mjmlParent !== null && MJML_INLINE_TEXT_PARENTS.has(mjmlParent) ? MJML_INLINE_SHORTCUTS : [];

export const mjmlPaletteGroup = (
  handleRef: RefObject<MarkupEditorHandle | null>,
  mjmlParent: string | null,
  options?: { disabled?: boolean },
): EditorPaletteGroup => {
  const inlineItems =
    mjmlParent !== null && MJML_INLINE_TEXT_PARENTS.has(mjmlParent)
      ? inlineMarkItems(HTML_INLINE_MARKS, handleRef, options)
      : [];
  const elements = MJML_BLOCK_ELEMENTS.filter((element) => canNestMjml(mjmlParent, element.id));

  return {
    id: MarkupFormat.mjml,
    label: 'MJML',
    items: [...inlineItems, ...blockElementItems(elements, handleRef, options)],
  };
};
