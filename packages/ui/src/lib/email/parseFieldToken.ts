/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { fieldTokenAt } from '@template/email/render/authoring';

export const parseFieldToken = (text: string): string | null => {
  const trimmed = text.trim();
  const token = fieldTokenAt(trimmed);
  return token && token.length === trimmed.length ? token.expr : null;
};
