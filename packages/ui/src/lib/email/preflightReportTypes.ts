/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses feature:email
 */
import type { PreflightFinding, PreflightSummary } from '@template/email/preflight/types';

export type PreflightFindingGroup = PreflightFinding & { key: string; count: number };

export type PreflightReport = {
  groups: PreflightFindingGroup[];
  summary: PreflightSummary;
  renderWarningCount: number;
};
