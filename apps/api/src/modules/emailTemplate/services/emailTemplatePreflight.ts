/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses primitive:shared
 */
import type { CommunicationKind } from '@template/db';
import { type PreflightResult, runPreflight } from '@template/email/preflight';
import { collectConditionFieldPaths } from '@template/email/rules/collectHydrationPaths';
import {
  type EmailDraftInput,
  renderEmailDraft,
} from '#/modules/emailTemplate/services/renderEmailDraft';

export type EmailTemplatePreflightInput = EmailDraftInput & { kind?: CommunicationKind };

export type EmailTemplatePreflightResult = PreflightResult & { renderWarnings: string[] };

export const emailTemplatePreflight = async (
  input: EmailTemplatePreflightInput,
  { isLocated = true }: { isLocated?: boolean } = {},
): Promise<EmailTemplatePreflightResult> => {
  const draft = await renderEmailDraft(input);
  const result = await runPreflight({
    mjml: draft.expandedMjml,
    subject: draft.subject,
    html: draft.html,
    fieldPaths: collectConditionFieldPaths(`${draft.expandedMjml}\n${input.subject ?? ''}`),
    renderWarnings: draft.renderWarnings,
    lens: draft.lens,
    tokenUnresolvedSeverity: input.slug ? 'error' : 'warning',
    unsubscribeSeverity: input.kind === 'marketing' ? 'error' : 'warning',
    sourceMjml: isLocated ? input.mjml : undefined,
  });
  return { ...result, renderWarnings: draft.renderWarnings };
};
