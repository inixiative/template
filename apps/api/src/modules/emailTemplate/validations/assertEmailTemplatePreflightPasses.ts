/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses primitive:shared
 */
import { makeError } from '#/lib/errors';
import {
  type EmailTemplatePreflightInput,
  emailTemplatePreflight,
} from '#/modules/emailTemplate/services/emailTemplatePreflight';

export const assertEmailTemplatePreflightPasses = async (
  input: EmailTemplatePreflightInput,
): Promise<void> => {
  const { findings } = await emailTemplatePreflight(input, { isLocated: false });
  const errors = findings.filter((finding) => finding.severity === 'error');
  if (!errors.length) return;
  throw makeError({
    status: 422,
    message: `This email can't be saved yet. ${errors.map((finding) => finding.message).join(' ')}`,
  });
};
