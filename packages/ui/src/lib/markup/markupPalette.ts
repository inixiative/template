/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses feature:email
 */
import type { EditorPaletteGroup } from '@template/ui/components/primitives/EditorPalette';
import type {
  MarkupEditorHandle,
  MarkupSelection,
} from '@template/ui/hooks/useMarkupEditorSelection';
import { mjmlPaletteAt } from '@template/ui/lib/email/mjmlPalette';
import { HTML_PALETTE } from '@template/ui/lib/markup/htmlPalette';
import { MARKDOWN_PALETTE } from '@template/ui/lib/markup/markdownPalette';
import { MarkupFormat, type MarkupPalette } from '@template/ui/lib/markup/markupFormat';
import type { RefObject } from 'react';

const PLAIN_TEXT_PALETTE: MarkupPalette = {
  label: 'Plain text',
  inlineMarks: [],
  blockElements: [],
};

const PALETTE_AT: Record<MarkupFormat, (selection?: MarkupSelection) => MarkupPalette> = {
  [MarkupFormat.mjml]: mjmlPaletteAt,
  [MarkupFormat.html]: () => HTML_PALETTE,
  [MarkupFormat.markdown]: () => MARKDOWN_PALETTE,
  [MarkupFormat.plainText]: () => PLAIN_TEXT_PALETTE,
};

export const markupPaletteAt = (format: MarkupFormat, selection?: MarkupSelection): MarkupPalette =>
  PALETTE_AT[format](selection);

export const markupPaletteGroup = (
  format: MarkupFormat,
  handleRef: RefObject<MarkupEditorHandle | null>,
  selection?: MarkupSelection,
): EditorPaletteGroup => {
  const palette = markupPaletteAt(format, selection);
  return {
    id: format,
    label: palette.label,
    items: [
      ...palette.inlineMarks.map((mark) => ({
        id: mark.id,
        label: mark.label,
        glyph: mark.glyph,
        onSelect: () =>
          handleRef.current?.wrapSelection(mark.before, mark.after, mark.emptyPlaceholder),
      })),
      ...palette.blockElements.map((element) => ({
        id: element.id,
        label: element.label,
        glyph: element.glyph,
        onSelect: () => handleRef.current?.insertAtSelection(element.snippet, element.caretOffset),
      })),
    ],
  };
};
