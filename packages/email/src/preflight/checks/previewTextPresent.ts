/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { PREFLIGHT_CODE, type SyncPreflightCheck } from '@template/email/preflight/types';
import { mjmlPreviewText } from '@template/email/render/mjmlPreviewText';

export const previewTextPresent: SyncPreflightCheck = ({ mjml, scannedTags }) =>
  mjmlPreviewText(mjml, scannedTags).trim()
    ? []
    : [
        {
          code: PREFLIGHT_CODE.previewTextMissing,
          severity: 'warning',
          message: 'No preview text — inbox clients will show the first body text instead.',
          location: 'mjml',
        },
      ];
