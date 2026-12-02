/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { tagAttributePattern } from '@template/email/render/tagAttributePattern';
import { escape as escapeHtml } from 'lodash-es';

export const writeTagAttribute = (openTag: string, name: string, value: string | null): string => {
  const pattern = tagAttributePattern(name);
  if (value === null) return openTag.replace(pattern, '');
  const attribute = `${name}="${escapeHtml(value)}"`;
  if (pattern.test(openTag))
    return openTag.replace(pattern, (_match, space: string) => `${space}${attribute}`);
  const isSelfClosing = openTag.endsWith('/>');
  const closeAt = isSelfClosing ? openTag.length - 2 : openTag.length - 1;
  const head = openTag.slice(0, closeAt).replace(/\s+$/, '');
  return `${head} ${attribute}${isSelfClosing ? ' />' : '>'}`;
};
