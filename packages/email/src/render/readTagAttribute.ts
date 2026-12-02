/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { decodeHtmlEntities } from '@template/email/render/decodeHtmlEntities';

export const readTagAttribute = (openTag: string, name: string): string | undefined => {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(openTag);
  return match ? decodeHtmlEntities(match[1] ?? match[2] ?? '') : undefined;
};
