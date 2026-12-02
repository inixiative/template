/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { readFieldToken } from '@template/email/render/authoring';
import { emailDirectiveEnd } from '@template/ui/lib/email/emailDirectiveEnd';

export const emailSourceEnd = (source: string, at: number): number | null => {
  if (source.startsWith('{{#', at)) return emailDirectiveEnd(source, at);
  const token = readFieldToken(source, at);
  return token ? at + token.length : null;
};
