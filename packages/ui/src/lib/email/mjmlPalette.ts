/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { canNestMjml } from '@template/email/render/authoring';
import type { EditorPaletteGroup } from '@template/ui/components/primitives/EditorPalette';
import type { MarkupEditorHandle } from '@template/ui/hooks/useMarkupEditorSelection';
import {
  MarkupFormat,
  type MarkupInlineFormat,
  type MarkupShortcut,
  shortcutsFromInlineFormats,
} from '@template/ui/lib/markup/markupFormat';
import { blockElementItems, inlineFormatItems } from '@template/ui/lib/markup/markupPaletteItems';

export type MjmlElementSpec = {
  label: string;
  tag: string;
  snippet: string;
  caretOffset?: number;
};

const COLUMN = `<mj-column>
  <mj-text>Text</mj-text>
</mj-column>`;

const SECTION = `<mj-section>
  <mj-column>
    <mj-text>Text</mj-text>
  </mj-column>
</mj-section>`;

export const MJML_ELEMENTS: readonly MjmlElementSpec[] = [
  {
    label: 'Section',
    tag: 'mj-section',
    snippet: SECTION,
    caretOffset: SECTION.indexOf('Text'),
  },
  {
    label: 'Column',
    tag: 'mj-column',
    snippet: COLUMN,
    caretOffset: COLUMN.indexOf('Text'),
  },
  {
    label: 'Text',
    tag: 'mj-text',
    snippet: '<mj-text></mj-text>',
    caretOffset: '<mj-text>'.length,
  },
  {
    label: 'Button',
    tag: 'mj-button',
    snippet: '<mj-button href="#">Click</mj-button>',
    caretOffset: '<mj-button href="'.length,
  },
  {
    label: 'Image',
    tag: 'mj-image',
    snippet: '<mj-image src="" alt="" />',
    caretOffset: '<mj-image src="'.length,
  },
  { label: 'Divider', tag: 'mj-divider', snippet: '<mj-divider />' },
  { label: 'Spacer', tag: 'mj-spacer', snippet: '<mj-spacer height="20px" />' },
  {
    label: 'Social',
    tag: 'mj-social',
    snippet: '<mj-social>\n  <mj-social-element name="linkedin" />\n</mj-social>',
  },
];

const MJML_INLINE_FORMATS: readonly MarkupInlineFormat[] = [
  {
    id: 'mjml-bold',
    label: 'Bold',
    glyph: 'B',
    shortcutKey: 'b',
    before: '<strong>',
    after: '</strong>',
  },
  {
    id: 'mjml-italic',
    label: 'Italic',
    glyph: 'I',
    shortcutKey: 'i',
    before: '<em>',
    after: '</em>',
  },
  { id: 'mjml-link', label: 'Link', glyph: '<a>', before: '<a href="">', after: '</a>' },
];

export const MJML_SHORTCUTS: readonly MarkupShortcut[] =
  shortcutsFromInlineFormats(MJML_INLINE_FORMATS);

const INLINE_TEXT_PARENTS: ReadonlySet<string> = new Set(['mj-text', 'mj-button']);

export const mjmlPaletteGroup = (
  handleRef: { readonly current: MarkupEditorHandle | null },
  mjmlParent: string | null,
  options?: { disabled?: boolean },
): EditorPaletteGroup => {
  const disabled = options?.disabled ?? false;
  const inlineItems =
    mjmlParent !== null && INLINE_TEXT_PARENTS.has(mjmlParent)
      ? inlineFormatItems(MJML_INLINE_FORMATS, handleRef, disabled)
      : [];
  const elements = MJML_ELEMENTS.filter((element) => canNestMjml(mjmlParent, element.tag)).map(
    (element) => ({ ...element, id: element.tag }),
  );

  return {
    id: MarkupFormat.mjml,
    label: 'MJML',
    items: [...inlineItems, ...blockElementItems(elements, handleRef, disabled)],
  };
};
