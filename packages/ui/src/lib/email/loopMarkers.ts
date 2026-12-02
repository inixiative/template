/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import { EACH, END_EACH } from '@template/email/render/authoring';

export const loopMarkers = (path: string, binding: string): { open: string; close: string } => ({
  open: `${EACH}${path} as=${binding}}}`,
  close: END_EACH,
});
