/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import type { PreflightSummary } from '@template/email/preflight/types';
import type { PreflightFindingGroup } from '@template/ui/lib/email/preflightReportTypes';
import { sumBy } from 'lodash-es';

export const countPreflightSeverities = (
  groups: readonly PreflightFindingGroup[],
): PreflightSummary => ({
  errors: sumBy(groups, (group) => (group.severity === 'error' ? group.count : 0)),
  warnings: sumBy(groups, (group) => (group.severity === 'error' ? 0 : group.count)),
});
