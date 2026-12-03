/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */

import { RENDER_WARNING_CODE } from '@template/email/preflight/renderWarningCode';
import type { PreflightFinding } from '@template/email/preflight/types';
import type { PreflightFindingGroup } from '@template/ui/lib/email/preflightReportTypes';
import { sortBy } from 'lodash-es';

const groupKey = (finding: PreflightFinding) =>
  `${finding.code}|${finding.location ?? ''}|${finding.message}`;

export const groupPreflightFindings = (
  findings: readonly PreflightFinding[],
): PreflightFindingGroup[] => {
  const grouped = new Map<string, PreflightFindingGroup>();
  for (const finding of findings) {
    if (finding.code === RENDER_WARNING_CODE) continue;
    const key = groupKey(finding);
    const seen = grouped.get(key);
    if (!seen) {
      grouped.set(key, { ...finding, key, count: 1 });
      continue;
    }
    seen.count += 1;
    if (finding.ranges?.length) seen.ranges = [...(seen.ranges ?? []), ...finding.ranges];
  }
  return sortBy([...grouped.values()], (group) => (group.severity === 'error' ? 0 : 1));
};
