/**
 * @atlas
 * @kind parser
 * @partOf feature:email
 * @uses none
 */
import { findJsonEnd } from '@template/email/render/conditionParser/findJsonEnd';

export const markerEnd = (text: string, start: number): number => {
  const plainClose = text.indexOf('}}', start);
  const payloadStart = text.indexOf('{', start + 2);
  const hasPayload = payloadStart !== -1 && (plainClose === -1 || payloadStart < plainClose);
  if (!hasPayload) return plainClose === -1 ? -1 : plainClose + 2;

  const payloadEnd = findJsonEnd(text, payloadStart);
  if (payloadEnd === -1) return -1;
  const close = text.indexOf('}}', payloadEnd + 1);
  return close === -1 ? -1 : close + 2;
};
