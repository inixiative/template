/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses primitive:shared
 */
import { makeError } from '#/lib/errors';
import {
  type EmailTemplatePreviewInput,
  emailTemplatePreview,
} from '#/modules/emailTemplate/services/emailTemplatePreview';

export const assertEmailTemplatePreflightPasses = async (
  input: EmailTemplatePreviewInput,
): Promise<void> => {
  const { findings } = await emailTemplatePreview(
    { ...input, sampleData: undefined },
    { isLocated: false },
  );
  const errors = findings.filter((finding) => finding.severity === 'error');
  if (!errors.length) return;
  throw makeError({
    status: 422,
    message: `This email can't be saved yet. ${errors.map((finding) => finding.message).join(' ')}`,
  });
};
