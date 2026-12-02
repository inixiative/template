/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { tagAttributes } from '@template/email/render/tagAttributes';
import { escape as escapeHtml } from 'lodash-es';

export const openTagWithAttribute = (
  openTag: string,
  name: string,
  value: string | null,
): string => {
  const written = value === null ? '' : ` ${name}="${escapeHtml(value)}"`;
  const existing = tagAttributes(openTag).find((attribute) => attribute.name === name);
  if (existing) return openTag.slice(0, existing.from) + written + openTag.slice(existing.to);
  const end = openTag.search(/\s*\/?>$/);
  return openTag.slice(0, end) + written + openTag.slice(end);
};
