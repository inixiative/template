/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { sourceImages } from '@template/email/preflight/checks/sourceImages';
import { PREFLIGHT_CODE, type SyncPreflightCheck } from '@template/email/preflight/types';

export const imagesHaveAlt: SyncPreflightCheck = ({ mjml, scannedTags }) =>
  sourceImages(mjml, scannedTags)
    .filter((image) => !image.alt.trim())
    .map(({ tag, src }) => ({
      code: PREFLIGHT_CODE.imageAltMissing,
      severity: 'warning' as const,
      message:
        'An image has no alt text — it reads as nothing when images are blocked or read aloud.',
      location: src.trim() || 'mjml',
      ranges: [{ from: tag.from, to: tag.to }],
    }));
