/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { sourceImages } from '@template/email/preflight/checks/sourceImages';
import type { SyncPreflightCheck } from '@template/email/preflight/types';

export const imagesHaveSources: SyncPreflightCheck = ({ mjml }) =>
  sourceImages(mjml)
    .filter((image) => image.isImageBlock && (!image.src.trim() || image.src.trim() === '#'))
    .map(({ tag }) => ({
      code: 'image.src.missing',
      severity: 'error' as const,
      message: 'An image has no source. Choose an image or remove the block.',
      location: 'mjml',
      ranges: [{ from: tag.from, to: tag.to }],
    }));
