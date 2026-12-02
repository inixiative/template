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
  const rendered = await renderEmailDraft(input);
  const result = await runPreflight({
    mjml: rendered.expandedMjml,
    subject: rendered.subject,
    html: rendered.html,
    fieldPaths: collectConditionFieldPaths(`${rendered.expandedMjml}\n${input.subject ?? ''}`),
    renderWarnings: rendered.renderWarnings,
    lens: rendered.lens,
    tokenUnresolvedSeverity: input.slug ? 'error' : 'warning',
    unsubscribeSeverity: input.kind === 'marketing' ? 'error' : 'warning',
    draft: isLocated ? { mjml: input.mjml, subject: input.subject ?? '' } : undefined,
  });
  return { ...result, renderWarnings: rendered.renderWarnings };
};
