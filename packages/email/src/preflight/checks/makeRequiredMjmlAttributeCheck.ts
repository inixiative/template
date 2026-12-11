/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { SyncPreflightCheck } from '@template/email/preflight/types';
import { makeInheritedAttributeLookup } from '@template/email/render/makeInheritedAttributeLookup';
import { scanBodyTags } from '@template/email/render/scanBodyTags';

export const makeRequiredMjmlAttributeCheck =
  (name: string, attribute: string, code: string, message: string): SyncPreflightCheck =>
  ({ mjml }) => {
    const attributeOf = makeInheritedAttributeLookup(mjml, name, attribute);
    return scanBodyTags(mjml)
      .filter((tag) => tag.name === name && !tag.isClose && tag.to !== -1)
      .filter((tag) => {
        const value = attributeOf(mjml.slice(tag.from, tag.to))?.trim();
        return !value || value === '#';
      })
      .map(({ from, to }) => ({
        code,
        severity: 'error' as const,
        message,
        location: 'mjml',
        ranges: [{ from, to }],
      }));
  };
