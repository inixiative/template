/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { decodeHtmlEntities } from '@template/email/render/decodeHtmlEntities';
import { tagAttributePattern } from '@template/email/render/tagAttributePattern';

export const readTagAttribute = (openTag: string, name: string): string | undefined => {
  const match = tagAttributePattern(name).exec(openTag);
  return match ? decodeHtmlEntities(match[2] ?? match[3] ?? '') : undefined;
};
