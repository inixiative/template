/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { PlatformEmailOwnerModel } from '@template/email/render/platformEmailOwnerModels';
import {
  adminEmailTemplateCreate,
  adminEmailTemplatePreview,
  adminEmailTemplateReadMany,
  adminEmailTemplateReadManyQueryKey,
  adminEmailTemplateRuleSurface,
} from '@template/sdk';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailTemplateContextQueries } from '@template/ui/lib/email/emailTemplateContextQueries';
import {
  type EmailTemplateQueries,
  emailTemplateOwnerQueries,
} from '@template/ui/lib/email/emailTemplateOwnerQueries';

const platformEmailTemplateQueries = (ownerModel: PlatformEmailOwnerModel) =>
  emailTemplateOwnerQueries(
    (query) => adminEmailTemplateReadManyQueryKey({ query: { ...query, ownerModel } }),
    (opts) =>
      adminEmailTemplateReadMany({
        ...opts,
        query: { ...opts?.query, ownerModel },
        throwOnError: true,
      }),
    (opts) =>
      adminEmailTemplateCreate({ ...opts, body: { ...opts.body, ownerModel }, throwOnError: true }),
    (opts) =>
      adminEmailTemplatePreview({
        ...opts,
        body: { ...opts.body, ownerModel },
        throwOnError: true,
      }),
    (opts) =>
      adminEmailTemplateRuleSurface({
        ...opts,
        body: { ...opts.body, ownerModel },
        throwOnError: true,
      }),
  );

export const emailAuthoringQueries = (context: EmailAuthoringContext): EmailTemplateQueries =>
  context.type === 'admin'
    ? platformEmailTemplateQueries(context.ownerModel)
    : emailTemplateContextQueries(context);
