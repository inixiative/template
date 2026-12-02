/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses primitive:shared
 */
import { readMjmlPreviewText } from '@template/email/render/authoring';
import {
  type EmailDraftInput,
  renderEmailDraft,
  SAMPLE_VARIABLES,
} from '#/modules/emailTemplate/services/renderEmailDraft';

export type EmailTemplatePreviewResult = {
  html: string;
  subject: string;
  previewText: string;
  fromName: string;
  renderWarnings: string[];
};

export const emailTemplatePreview = async (
  input: EmailDraftInput,
): Promise<EmailTemplatePreviewResult> => {
  const draft = await renderEmailDraft(input);
  return {
    html: draft.html,
    subject: draft.subject,
    previewText: readMjmlPreviewText(draft.interpolatedMjml).trim(),
    fromName: String(SAMPLE_VARIABLES.sender?.name ?? ''),
    renderWarnings: draft.renderWarnings,
  };
};
