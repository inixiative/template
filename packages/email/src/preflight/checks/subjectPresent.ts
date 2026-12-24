/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { PREFLIGHT_CODE, type SyncPreflightCheck } from '@template/email/preflight/types';

export const subjectPresent: SyncPreflightCheck = ({ subject }) =>
  subject.trim()
    ? []
    : [
        {
          code: PREFLIGHT_CODE.subjectMissing,
          severity: 'error',
          message: 'The email renders with no subject.',
          location: 'subject',
        },
      ];
