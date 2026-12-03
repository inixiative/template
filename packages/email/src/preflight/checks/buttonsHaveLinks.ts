/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { SyncPreflightCheck } from '@template/email/preflight/types';
import { makeInheritedAttributeLookup } from '@template/email/render/makeInheritedAttributeLookup';
import { scanBodyTags } from '@template/email/render/scanBodyTags';

const isMissingHref = (href: string | undefined): boolean => {
  const trimmed = href?.trim() ?? '';
  return trimmed === '' || trimmed === '#';
};

export const buttonsHaveLinks: SyncPreflightCheck = ({ mjml }) => {
  const hrefOf = makeInheritedAttributeLookup(mjml, 'mj-button', 'href');
  return scanBodyTags(mjml)
    .filter((tag) => tag.name === 'mj-button' && !tag.isClose && tag.to !== -1)
    .filter((tag) => isMissingHref(hrefOf(mjml.slice(tag.from, tag.to))))
    .map((tag) => ({
      code: 'button.href.missing',
      severity: 'error' as const,
      message: 'A button has no link. Add the page it should open.',
      location: 'mjml',
      ranges: [{ from: tag.from, to: tag.to }],
    }));
};
