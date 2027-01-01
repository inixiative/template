/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import {
  MarkupFormat,
  type MarkupShortcut,
  shortcutsFromInlineMarks,
} from '@template/ui/lib/markup/markupFormat';
import { MARKUP_PALETTE_SPECS } from '@template/ui/lib/markup/markupPalette';

const SHORTCUTS_BY_FORMAT: Record<MarkupFormat, readonly MarkupShortcut[]> = {
  [MarkupFormat.mjml]: [],
  [MarkupFormat.html]: shortcutsFromInlineMarks(
    MARKUP_PALETTE_SPECS[MarkupFormat.html].inlineMarks,
  ),
  [MarkupFormat.markdown]: shortcutsFromInlineMarks(
    MARKUP_PALETTE_SPECS[MarkupFormat.markdown].inlineMarks,
  ),
  [MarkupFormat.plainText]: [],
};

export const markupShortcutsFor = (format: MarkupFormat): readonly MarkupShortcut[] =>
  SHORTCUTS_BY_FORMAT[format];
