/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import type { PreflightFindingGroup } from '@template/ui/lib/email/preflightReportTypes';

export const preflightLineLabel = (group: PreflightFindingGroup): string =>
  group.count > 1 ? `${group.message} (×${group.count})` : group.message;
