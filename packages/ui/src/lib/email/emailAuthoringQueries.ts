/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import { adminEmailTemplatePreflight, adminEmailTemplateRuleSurface } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailTemplateContextQueries } from '@template/ui/lib/email/emailTemplateContextQueries';
import { pick } from 'lodash-es';

const adminEmailTemplateQueries = {
  preflight: apiMutation((opts: Parameters<typeof adminEmailTemplatePreflight>[0]) =>
    adminEmailTemplatePreflight({ ...opts, throwOnError: true }),
  ),
  ruleSurface: apiMutation((opts: Parameters<typeof adminEmailTemplateRuleSurface>[0]) =>
    adminEmailTemplateRuleSurface({ ...opts, throwOnError: true }),
  ),
};

export const emailAuthoringQueries = (context: EmailAuthoringContext) =>
  context.type === 'admin'
    ? adminEmailTemplateQueries
    : pick(emailTemplateContextQueries(context), ['preflight', 'ruleSurface']);
