/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses primitive:shared
 */
import type { MjmlTag } from '@template/email/render/scanTags';
import type { EmailLens } from '@template/email/rules/emailLens';

export type PreflightSeverity = 'error' | 'warning';

export const PREFLIGHT_CODE = {
  subjectMissing: 'subject.missing',
  previewTextMissing: 'previewText.missing',
  unsubscribeMissing: 'unsubscribe.missing',
  buttonHrefMissing: 'button.href.missing',
  imageAltMissing: 'image.alt.missing',
  imageSrcMissing: 'image.src.missing',
  tokenUnresolved: 'token.unresolved',
  tokenOpaque: 'token.opaque',
  renderWarning: 'render.warning',
  spamTrigger: 'spam.trigger',
  componentDependentInvalid: 'component.dependent.invalid',
} as const;

export type PreflightCode = (typeof PREFLIGHT_CODE)[keyof typeof PREFLIGHT_CODE];

export const PREFLIGHT_CODE_SPECS = [
  { code: PREFLIGHT_CODE.subjectMissing, defaultSeverity: 'error' },
  { code: PREFLIGHT_CODE.previewTextMissing, defaultSeverity: 'warning' },
  { code: PREFLIGHT_CODE.unsubscribeMissing, defaultSeverity: 'warning' },
  { code: PREFLIGHT_CODE.buttonHrefMissing, defaultSeverity: 'error' },
  { code: PREFLIGHT_CODE.imageAltMissing, defaultSeverity: 'warning' },
  { code: PREFLIGHT_CODE.imageSrcMissing, defaultSeverity: 'error' },
  { code: PREFLIGHT_CODE.tokenUnresolved, defaultSeverity: 'error' },
  { code: PREFLIGHT_CODE.tokenOpaque, defaultSeverity: 'warning' },
  { code: PREFLIGHT_CODE.renderWarning, defaultSeverity: 'error' },
  { code: PREFLIGHT_CODE.spamTrigger, defaultSeverity: 'warning' },
  { code: PREFLIGHT_CODE.componentDependentInvalid, defaultSeverity: 'error' },
] as const satisfies readonly { code: PreflightCode; defaultSeverity: PreflightSeverity }[];

export const RENDER_WARNING_CODE = PREFLIGHT_CODE.renderWarning;

export const PREFLIGHT_FIELD_CODES: ReadonlySet<string> = new Set([
  PREFLIGHT_CODE.tokenUnresolved,
  PREFLIGHT_CODE.tokenOpaque,
]);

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
