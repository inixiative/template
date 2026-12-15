/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { makeRequiredMjmlAttributeCheck } from '@template/email/preflight/checks/makeRequiredMjmlAttributeCheck';
import { PREFLIGHT_CODE } from '@template/email/preflight/types';

export const imagesHaveSources = makeRequiredMjmlAttributeCheck(
  'mj-image',
  'src',
  PREFLIGHT_CODE.imageSrcMissing,
  'An image has no source. Choose an image or remove the block.',
);
