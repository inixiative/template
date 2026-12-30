/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { canNestMjml } from '@template/email/render/authoring';
import type {
  EditorPaletteGroup,
  EditorPaletteItem,
} from '@template/ui/components/primitives/EditorPalette';
import type {
  MarkupEditorHandle,
  MarkupShortcut,
} from '@template/ui/components/primitives/MarkupEditor';

export type MjmlElementSpec = {
  label: string;
  tag: string;
  snippet: string;
  caretOffset?: number;
};

type InlineFormatSpec = {
  id: string;
  label: string;
  glyph: string;
  shortcutKey?: string;
  before: string;
  after: string;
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

const MJML_INLINE_FORMATS: readonly InlineFormatSpec[] = [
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

export const MJML_SHORTCUTS: readonly MarkupShortcut[] = MJML_INLINE_FORMATS.flatMap((entry) =>
  entry.shortcutKey ? [{ key: entry.shortcutKey, before: entry.before, after: entry.after }] : [],
);

const INLINE_TEXT_PARENTS: ReadonlySet<string> = new Set(['mj-text', 'mj-button']);

export const mjmlPaletteGroup = (
  handleRef: { readonly current: MarkupEditorHandle | null },
  mjmlParent: string | null,
  options?: { disabled?: boolean },
): EditorPaletteGroup => {
  const disabled = options?.disabled ?? false;
  const items: EditorPaletteItem[] = [];

  if (mjmlParent !== null && INLINE_TEXT_PARENTS.has(mjmlParent)) {
    for (const inline of MJML_INLINE_FORMATS) {
      items.push({
        id: inline.id,
        label: inline.label,
        glyph: inline.glyph,
        disabled,
        onSelect: () => handleRef.current?.wrapSelection(inline.before, inline.after),
      });
    }
  }

  for (const element of MJML_ELEMENTS) {
    if (!canNestMjml(mjmlParent, element.tag)) continue;
    items.push({
      id: element.tag,
      label: element.label,
      disabled,
      onSelect: () => handleRef.current?.insertAtSelection(element.snippet, element.caretOffset),
    });
  }

  return { id: 'mjml', label: 'MJML', items };
};
