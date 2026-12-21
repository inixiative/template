/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses primitive:shared
 */
import {
  PREFLIGHT_CODE,
  type PreflightFinding,
  type SyncPreflightCheck,
} from '@template/email/preflight/types';
import { collectJsonOpacityWarnings } from '@template/email/rules/collectJsonOpacityWarnings';
import { checkExpectedPathsResolveInLens } from '@template/email/rules/componentExpectations';

export const unresolvedLensPaths: SyncPreflightCheck = ({
  fieldPaths,
  lens,
  tokenUnresolvedSeverity = 'error',
}) => {
  if (!lens) return [];
  const findings: PreflightFinding[] = checkExpectedPathsResolveInLens([...fieldPaths], lens)
    .filter((check) => !check.ok)
    .map((check) => ({
      code: PREFLIGHT_CODE.tokenUnresolved,
      severity: tokenUnresolvedSeverity,
      message: `{{${check.path}}} does not resolve for this template's recipient, sender or data.`,
      location: check.path,
    }));
  for (const message of collectJsonOpacityWarnings([...fieldPaths], lens)) {
    findings.push({
      code: PREFLIGHT_CODE.tokenOpaque,
      severity: 'warning',
      message,
      location: 'mjml',
    });
  }
  return findings;
};
