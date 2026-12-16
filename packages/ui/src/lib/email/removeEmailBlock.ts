/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { EmailBlock } from '@template/ui/lib/email/emailBlockTypes';
import { spliceSourceRange } from '@template/ui/lib/email/spliceSourceRange';

export const removeEmailBlock = (mjml: string, block: EmailBlock): string =>
  spliceSourceRange(mjml, block.removeRange, '');
