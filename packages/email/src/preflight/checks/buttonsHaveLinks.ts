/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { makeRequiredMjmlAttributeCheck } from '@template/email/preflight/checks/makeRequiredMjmlAttributeCheck';
import { PREFLIGHT_CODE } from '@template/email/preflight/types';

export const buttonsHaveLinks = makeRequiredMjmlAttributeCheck(
  'mj-button',
  'href',
  PREFLIGHT_CODE.buttonHrefMissing,
  'A button has no link. Add the page it should open.',
);
