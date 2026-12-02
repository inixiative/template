/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { decodeHtmlEntities } from '@template/email/render/decodeHtmlEntities';
import { tagAttributes } from '@template/email/render/tagAttributes';

export const tagAttributeValue = (openTag: string, name: string): string | undefined => {
  const attribute = tagAttributes(openTag).find((candidate) => candidate.name === name);
  return attribute && decodeHtmlEntities(attribute.value ?? '');
};
