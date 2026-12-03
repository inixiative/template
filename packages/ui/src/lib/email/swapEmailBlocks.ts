/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailBlock } from '@template/ui/lib/email/emailBlockTypes';

export const swapEmailBlocks = (mjml: string, first: EmailBlock, second: EmailBlock): string => {
  const [earlier, later] = first.range.from < second.range.from ? [first, second] : [second, first];
  return [
    mjml.slice(0, earlier.range.from),
    mjml.slice(later.range.from, later.range.to),
    mjml.slice(earlier.range.to, later.range.from),
    mjml.slice(earlier.range.from, earlier.range.to),
    mjml.slice(later.range.to),
  ].join('');
};
