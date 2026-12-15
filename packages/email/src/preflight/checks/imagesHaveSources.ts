/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { makeRequiredMjmlAttributeCheck } from '@template/email/preflight/checks/makeRequiredMjmlAttributeCheck';

export const imagesHaveSources = makeRequiredMjmlAttributeCheck(
  'mj-image',
  'src',
  'image.src.missing',
  'An image has no source. Choose an image or remove the block.',
);
