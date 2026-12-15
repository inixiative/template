/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses feature:email
 */
import type { PreflightSummary } from '@template/email/preflight/types';
import { countedNoun } from '@template/ui/lib/email/countedNoun';

export const preflightSummaryLabel = ({ errors, warnings }: PreflightSummary): string =>
  [
    errors > 0 ? countedNoun(errors, 'error') : null,
    warnings > 0 ? countedNoun(warnings, 'warning') : null,
  ]
    .filter(Boolean)
    .join(' · ');
