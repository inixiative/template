/**
 * @atlas
 * @kind constant
 * @partOf primitive:ui
 * @uses none
 */
import { MarkupFormat } from '@template/ui/lib/markup/markupFormat';

export const PLAIN_TEXT_PALETTE_SPEC = {
  id: MarkupFormat.plainText,
  label: 'Plain text',
  inlineMarks: [],
  blockElements: [],
} as const;
