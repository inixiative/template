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

const sourceFindingsOf = (
  input: PreflightInput & { sourceMjml: string },
  checks: readonly PreflightCheck[],
  checked: PreflightFinding[],
): Promise<PreflightFinding[]> | PreflightFinding[] =>
  input.sourceMjml === input.mjml
    ? checked
    : runChecks(
        { ...input, mjml: input.sourceMjml },
        SOURCE_LOCATED_CHECKS.filter((check) => checks.includes(check)),
      );

export const runPreflight = async (
  input: PreflightInput,
  checks: readonly PreflightCheck[] = ALL_PREFLIGHT_CHECKS,
): Promise<PreflightResult> => {
  const checked = await runChecks(input, checks);
  const { sourceMjml } = input;
  const findings =
    sourceMjml === undefined
      ? checked
      : locatePreflightFindings(checked, {
          sourceMjml,
          checkedMjml: input.mjml,
          subject: input.subject,
          sourceFindings: await sourceFindingsOf({ ...input, sourceMjml }, checks, checked),
        });
  return {
    findings,
    summary: {
      errors: findings.filter((finding) => finding.severity === 'error').length,
      warnings: findings.filter((finding) => finding.severity === 'warning').length,
    },
  };
};
