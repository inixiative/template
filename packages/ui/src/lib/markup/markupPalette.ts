/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import type { EditorPaletteGroup } from '@template/ui/components/primitives/EditorPalette';
import type { MarkupEditorHandle } from '@template/ui/hooks/useMarkupEditorSelection';
import { HTML_PALETTE_SPEC } from '@template/ui/lib/markup/htmlPalette';
import { MARKDOWN_PALETTE_SPEC } from '@template/ui/lib/markup/markdownPalette';
import {
  type MarkupBlockElement,
  MarkupFormat,
  type MarkupInlineMark,
} from '@template/ui/lib/markup/markupFormat';
import { blockElementItems, inlineMarkItems } from '@template/ui/lib/markup/markupPaletteItems';
import { PLAIN_TEXT_PALETTE_SPEC } from '@template/ui/lib/markup/plainTextPalette';
import type { RefObject } from 'react';

export type NonMjmlMarkupFormat = Exclude<MarkupFormat, typeof MarkupFormat.mjml>;

export type MarkupPaletteSpec = {
  readonly id: MarkupFormat;
  readonly label: string;
  readonly inlineMarks: readonly MarkupInlineMark[];
  readonly blockElements: readonly MarkupBlockElement[];
};

export const MARKUP_PALETTE_SPECS: Record<NonMjmlMarkupFormat, MarkupPaletteSpec> = {
  [MarkupFormat.html]: HTML_PALETTE_SPEC,
  [MarkupFormat.markdown]: MARKDOWN_PALETTE_SPEC,
  [MarkupFormat.plainText]: PLAIN_TEXT_PALETTE_SPEC,
};

export const markupPaletteGroup = (
  format: NonMjmlMarkupFormat,
  handleRef: RefObject<MarkupEditorHandle | null>,
  options?: { disabled?: boolean },
): EditorPaletteGroup => {
  const spec = MARKUP_PALETTE_SPECS[format];
  return {
    id: spec.id,
    label: spec.label,
    items: [
      ...inlineMarkItems(spec.inlineMarks, handleRef, options),
      ...blockElementItems(spec.blockElements, handleRef, options),
    ],
  };
};
