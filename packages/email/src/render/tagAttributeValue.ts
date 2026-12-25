/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { tagAttributes } from '@template/email/render/tagAttributes';
import { decode } from 'he';

export const tagAttributeValue = (openTag: string, name: string): string | undefined => {
  const attribute = tagAttributes(openTag).find((candidate) => candidate.name === name);
  return attribute && decode(attribute.value ?? '');
};
