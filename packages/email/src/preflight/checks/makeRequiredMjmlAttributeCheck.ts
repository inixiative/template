/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { SyncPreflightCheck } from '@template/email/preflight/types';
import { scanBodyTags } from '@template/email/render/scanBodyTags';
import { tagAttributeValue } from '@template/email/render/tagAttributeValue';

export const makeRequiredMjmlAttributeCheck =
  (name: string, attribute: string, code: string, message: string): SyncPreflightCheck =>
  ({ mjml, scannedTags }) =>
    scanBodyTags(mjml, { tags: scannedTags })
      .filter((tag) => tag.name === name && !tag.isClose && tag.to !== -1)
      .filter((tag) => {
        const value = tagAttributeValue(mjml.slice(tag.from, tag.to), attribute)?.trim();
        return !value || value === '#';
      })
      .map(({ from, to }) => ({
        code,
        severity: 'error' as const,
        message,
        location: 'mjml',
        ranges: [{ from, to }],
      }));
