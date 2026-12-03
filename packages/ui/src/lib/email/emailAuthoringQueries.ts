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
import { apiMutation } from '@template/ui/lib/apiMutation';
import type { EmailAuthoringContext } from '@template/ui/lib/email/emailAuthoringContext';
import { emailTemplateByIdQueries } from '@template/ui/lib/email/emailTemplateByIdQueries';
import {
  type EmailTemplateCreateOptions,
  type EmailTemplateListQuery,
  type EmailTemplatePreviewOptions,
  type EmailTemplateQueries,
  type EmailTemplateReadManyOptions,
  type EmailTemplateRuleSurfaceOptions,
  emailTemplateContextQueries,
} from '@template/ui/lib/email/emailTemplateContextQueries';

const platformEmailTemplateQueries = (ownerModel: PlatformEmailOwnerModel) =>
  ({
    readManyQueryKey: (query?: EmailTemplateListQuery) =>
      adminEmailTemplateReadManyQueryKey({ query: { ...query, ownerModel } }),
    readMany: apiMutation((opts: EmailTemplateReadManyOptions) =>
      adminEmailTemplateReadMany({
        ...opts,
        query: { ...opts?.query, ownerModel },
        throwOnError: true,
      }),
    ),
    create: apiMutation((opts: EmailTemplateCreateOptions) =>
      adminEmailTemplateCreate({
        ...opts,
        body: { ...opts.body, ownerModel },
        throwOnError: true,
      }),
    ),
    ...emailTemplateByIdQueries,
    preview: apiMutation((opts: EmailTemplatePreviewOptions) =>
      adminEmailTemplatePreview({
        ...opts,
        body: { ...opts.body, ownerModel },
        throwOnError: true,
      }),
    ),
    ruleSurface: apiMutation((opts: EmailTemplateRuleSurfaceOptions) =>
      adminEmailTemplateRuleSurface({
        ...opts,
        body: { ...opts.body, ownerModel },
        throwOnError: true,
      }),
    ),
  }) satisfies EmailTemplateQueries;

export const emailAuthoringQueries = (context: EmailAuthoringContext): EmailTemplateQueries =>
  context.type === 'admin'
    ? platformEmailTemplateQueries(context.ownerModel)
    : emailTemplateContextQueries(context);
