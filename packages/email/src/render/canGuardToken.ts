/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { RESERVED_SCOPE_ROOTS } from '@template/email/render/conditionParser/grammar';
import { fieldTokenAt } from '@template/email/render/fieldTokenAt';

export const canGuardToken = (expr: string): boolean => {
  const token = fieldTokenAt(`{{${expr}}}`);
  if (!token || token.expr !== expr || expr.startsWith('datetime ')) return false;
  return RESERVED_SCOPE_ROOTS.has(expr.split('.')[0] ?? '');
};
