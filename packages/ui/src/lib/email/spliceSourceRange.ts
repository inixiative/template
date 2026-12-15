/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { SourceRange } from '@template/ui/lib/email/emailBlockTypes';

export const spliceSourceRange = (mjml: string, range: SourceRange, text: string): string =>
  `${mjml.slice(0, range.from)}${text}${mjml.slice(range.to)}`;
