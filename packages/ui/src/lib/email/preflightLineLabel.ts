/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */

import { PREFLIGHT_FIELD_CODES } from '@template/email/preflight/preflightFieldCodes';
import { type EmailFieldLabels, fieldLabel } from '@template/ui/lib/email/fieldLabel';
import type { PreflightFindingGroup } from '@template/ui/lib/email/preflightReportTypes';

export const preflightLineLabel = (
  group: PreflightFindingGroup,
  labels?: EmailFieldLabels,
): string => {
  const path = group.location;
  const message =
    labels && path && PREFLIGHT_FIELD_CODES.has(group.code)
      ? group.message.replace(`{{${path}}}`, () => fieldLabel(path, labels))
      : group.message;
  return group.count > 1 ? `${message} (×${group.count})` : message;
};
