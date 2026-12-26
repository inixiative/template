/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma, primitive:shared
 */
import type { CommunicationKind } from '@template/db';
import { type PreflightResult, runPreflight } from '@template/email/preflight';
import { mjmlPreviewText } from '@template/email/render/authoring';
import type { Variables } from '@template/email/render/interpolate';
import { collectConditionFieldPaths } from '@template/email/rules/collectHydrationPaths';
import type { EmailPreviewSampleData } from '#/modules/emailTemplate/schemas/emailPreviewSampleData.schema';
import {
  type EmailDraftInput,
  renderEmailDraft,
} from '#/modules/emailTemplate/services/renderEmailDraft';

export type EmailTemplatePreviewInput = EmailDraftInput & { kind?: CommunicationKind };

export type EmailTemplatePreviewResult = PreflightResult & {
  html: string;
  subject: string;
  previewText: string;
  sampleDefaults: Variables;
};

// One render serves both the preview and its preflight; save runs the same checks unlocated.
export const emailTemplatePreview = async (
  input: EmailTemplatePreviewInput & { sampleData?: EmailPreviewSampleData },
  { isLocated = true }: { isLocated?: boolean } = {},
): Promise<EmailTemplatePreviewResult> => {
  const rendered = await renderEmailDraft(input, input.sampleData);
  const preflight = await runPreflight({
    mjml: rendered.expandedMjml,
    dependentFindings: rendered.dependentFindings,
    subject: rendered.subject,
    html: rendered.html,
    fieldPaths: collectConditionFieldPaths(`${rendered.expandedMjml}\n${input.subject ?? ''}`),
    renderWarnings: rendered.renderWarnings,
    lens: rendered.lens,
    tokenUnresolvedSeverity: input.slug ? 'error' : 'warning',
    unsubscribeSeverity: input.kind && input.kind !== 'system' ? 'error' : 'warning',
    draft: isLocated ? { mjml: input.mjml, subject: input.subject ?? '' } : undefined,
  });
  return {
    html: rendered.html,
    sampleDefaults: rendered.sampleDefaults,
    subject: rendered.subject,
    previewText: mjmlPreviewText(rendered.interpolatedMjml).trim(),
    ...preflight,
  };
};
