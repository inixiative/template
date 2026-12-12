/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses none
 */
import { ALL_PREFLIGHT_CHECKS, SOURCE_LOCATED_CHECKS } from '@template/email/preflight/checks';
import { locatePreflightFindings } from '@template/email/preflight/locatePreflightFindings';
import type {
  PreflightCheck,
  PreflightDraft,
  PreflightFinding,
  PreflightInput,
  PreflightResult,
} from '@template/email/preflight/types';

const SEVERITY_RANK = { error: 0, warning: 1 } as const;

const runChecks = async (
  input: PreflightInput,
  checks: readonly PreflightCheck[],
): Promise<PreflightFinding[]> => {
  const results = await Promise.allSettled(
    checks.map((check) => Promise.resolve().then(() => check(input))),
  );
  return results
    .flatMap((result) =>
      result.status === 'fulfilled'
        ? result.value
        : [
            {
              code: 'preflight.failed',
              severity: 'error' as const,
              message: `Preflight check failed: ${result.reason instanceof Error ? result.reason.message : String(result.reason)}`,
            },
          ],
    )
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
};

const draftFindingsOf = (
  input: PreflightInput & { draft: PreflightDraft },
  checks: readonly PreflightCheck[],
  checked: PreflightFinding[],
): Promise<PreflightFinding[]> | PreflightFinding[] =>
  input.draft.mjml === input.mjml
    ? checked
    : runChecks(
        { ...input, mjml: input.draft.mjml },
        SOURCE_LOCATED_CHECKS.filter((check) => checks.includes(check)),
      );

export const runPreflight = async (
  input: PreflightInput,
  checks: readonly PreflightCheck[] = ALL_PREFLIGHT_CHECKS,
): Promise<PreflightResult> => {
  const checked = [...(input.dependentFindings ?? []), ...(await runChecks(input, checks))];
  const { draft } = input;
  const findings =
    draft === undefined
      ? checked
      : locatePreflightFindings(checked, {
          draft,
          checkedMjml: input.mjml,
          draftFindings: await draftFindingsOf({ ...input, draft }, checks, checked),
        });
  return {
    findings,
    summary: {
      errors: findings.filter((finding) => finding.severity === 'error').length,
      warnings: findings.filter((finding) => finding.severity === 'warning').length,
    },
  };
};
