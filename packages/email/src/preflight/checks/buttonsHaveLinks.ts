/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { makeRequiredMjmlAttributeCheck } from '@template/email/preflight/checks/makeRequiredMjmlAttributeCheck';

export const buttonsHaveLinks = makeRequiredMjmlAttributeCheck(
  'mj-button',
  'href',
  'button.href.missing',
  'A button has no link. Add the page it should open.',
);
