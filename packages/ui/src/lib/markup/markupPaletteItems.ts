/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { EditorPaletteItem } from '@template/ui/components/primitives/EditorPalette';
import type { MarkupEditorHandle } from '@template/ui/hooks/useMarkupEditorSelection';
import type { MarkupElementSpec, MarkupInlineFormat } from '@template/ui/lib/markup/markupFormat';

export const inlineFormatItems = (
  formats: readonly MarkupInlineFormat[],
  handleRef: { readonly current: MarkupEditorHandle | null },
  disabled = false,
): EditorPaletteItem[] =>
  formats.map((entry) => ({
    id: entry.id,
    label: entry.label,
    glyph: entry.glyph,
    disabled,
    onSelect: () => handleRef.current?.wrapSelection(entry.before, entry.after),
  }));

export const blockElementItems = (
  elements: readonly MarkupElementSpec[],
  handleRef: { readonly current: MarkupEditorHandle | null },
  disabled = false,
): EditorPaletteItem[] =>
  elements.map((element) => ({
    id: element.id,
    label: element.label,
    glyph: element.glyph,
    disabled,
    onSelect: () => handleRef.current?.insertAtSelection(element.snippet, element.caretOffset),
  }));
