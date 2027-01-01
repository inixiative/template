/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { EditorPaletteItem } from '@template/ui/components/primitives/EditorPalette';
import type { MarkupEditorHandle } from '@template/ui/hooks/useMarkupEditorSelection';
import type { MarkupBlockElement, MarkupInlineMark } from '@template/ui/lib/markup/markupFormat';
import type { RefObject } from 'react';

export const inlineMarkItems = (
  marks: readonly MarkupInlineMark[],
  handleRef: RefObject<MarkupEditorHandle | null>,
  options?: { disabled?: boolean },
): EditorPaletteItem[] => {
  const disabled = options?.disabled ?? false;
  return marks.map((entry) => ({
    id: entry.id,
    label: entry.label,
    glyph: entry.glyph,
    disabled,
    onSelect: () => handleRef.current?.wrapSelection(entry.before, entry.after),
  }));
};

export const blockElementItems = (
  elements: readonly MarkupBlockElement[],
  handleRef: RefObject<MarkupEditorHandle | null>,
  options?: { disabled?: boolean },
): EditorPaletteItem[] => {
  const disabled = options?.disabled ?? false;
  return elements.map((element) => ({
    id: element.id,
    label: element.label,
    glyph: element.glyph,
    disabled,
    onSelect: () => handleRef.current?.insertAtSelection(element.snippet, element.caretOffset),
  }));
};
