/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

import { RENDER_WARNING_CODE } from '@template/email/preflight/renderWarningCode';
import type { SyncPreflightCheck } from '@template/email/preflight/types';

export const renderWarningFindings: SyncPreflightCheck = ({ renderWarnings }) =>
  renderWarnings.map((message) => ({
    code: RENDER_WARNING_CODE,
    severity: 'error',
    message,
    location: 'mjml',
  }));
