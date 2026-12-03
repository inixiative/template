/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { HeadingBlock, TextBlock } from '@template/ui/lib/email/emailBlockTypes';
import { spliceSourceRange } from '@template/ui/lib/email/spliceSourceRange';

export const updateTextBlock = (
  mjml: string,
  block: TextBlock | HeadingBlock,
  html: string,
): string => spliceSourceRange(mjml, block.innerRange, html);
