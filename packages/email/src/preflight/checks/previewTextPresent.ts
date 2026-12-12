/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { SyncPreflightCheck } from '@template/email/preflight/types';
import { mjmlPreviewText } from '@template/email/render/mjmlPreviewText';

export const previewTextPresent: SyncPreflightCheck = ({ mjml }) =>
  mjmlPreviewText(mjml).trim()
    ? []
    : [
        {
          code: 'previewText.missing',
          severity: 'warning',
          message: 'No preview text — inbox clients will show the first body text instead.',
          location: 'mjml',
        },
      ];
