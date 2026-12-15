/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses primitive:shared
 */
import type { MjmlTag } from '@template/email/render/scanTags';
import type { EmailLens } from '@template/email/rules/emailLens';

export const RENDER_WARNING_CODE = 'render.warning';

export const PREFLIGHT_FIELD_CODES: ReadonlySet<string> = new Set([
  'token.unresolved',
  'token.opaque',
]);

export type PreflightSeverity = 'error' | 'warning';

export type PreflightSourceRange = { from: number; to: number };

export type PreflightTarget = 'subject' | 'previewText' | 'email';

export type PreflightFinding = {
  code: string;
  severity: PreflightSeverity;
  message: string;
  location?: string;
  ranges?: PreflightSourceRange[];
  target?: PreflightTarget;
};

export type PreflightInput = {
  mjml: string;
  subject: string;
  html: string;
  fieldPaths: readonly string[];
  renderWarnings: readonly string[];
  lens?: EmailLens;
  tokenUnresolvedSeverity?: PreflightSeverity;
  unsubscribeSeverity?: PreflightSeverity;
  draft?: PreflightDraft;
  dependentFindings?: PreflightFinding[];
  scannedTags?: readonly MjmlTag[];
};

// The email as its author wrote it, before components expand and fields interpolate.
export type PreflightDraft = { mjml: string; subject: string };

export type PreflightCheck = (
  input: PreflightInput,
) => PreflightFinding[] | Promise<PreflightFinding[]>;

export type SyncPreflightCheck = (input: PreflightInput) => PreflightFinding[];

export type PreflightSummary = { errors: number; warnings: number };

export type PreflightResult = { findings: PreflightFinding[]; summary: PreflightSummary };
