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
import {
  type EmailTemplateCreateOptions,
  type EmailTemplateListQuery,
  type EmailTemplatePreviewOptions,
  type EmailTemplateQueries,
  type EmailTemplateReadManyOptions,
  type EmailTemplateRuleSurfaceOptions,
  emailTemplateContextQueries,
} from '@template/ui/lib/email/emailTemplateContextQueries';
import { emailTemplateRowQueries } from '@template/ui/lib/email/emailTemplateRowQueries';

const platformEmailTemplateQueries = (ownerModel: PlatformEmailOwnerModel) =>
  ({
    readManyQueryKey: (query?: EmailTemplateListQuery) =>
      adminEmailTemplateReadManyQueryKey({ query: { ...query, ownerModel } }),
    readMany: apiMutation((opts: EmailTemplateReadManyOptions) =>
      adminEmailTemplateReadMany({
        client: opts?.client,
        query: { ...opts?.query, ownerModel },
        throwOnError: true,
      }),
    ),
    create: apiMutation((opts: EmailTemplateCreateOptions) =>
      adminEmailTemplateCreate({
        client: opts.client,
        body: { ...opts.body, ownerModel },
        throwOnError: true,
      }),
    ),
    ...emailTemplateRowQueries,
    preview: apiMutation((opts: EmailTemplatePreviewOptions) =>
      adminEmailTemplatePreview({
        client: opts.client,
        body: { ...opts.body, ownerModel },
        throwOnError: true,
      }),
    ),
    ruleSurface: apiMutation((opts: EmailTemplateRuleSurfaceOptions) =>
      adminEmailTemplateRuleSurface({
        client: opts.client,
        body: { ...opts.body, ownerModel },
        throwOnError: true,
      }),
    ),
  }) satisfies EmailTemplateQueries;

export const emailAuthoringQueries = (context: EmailAuthoringContext): EmailTemplateQueries =>
  context.type === 'admin'
    ? platformEmailTemplateQueries(context.ownerModel)
    : emailTemplateContextQueries(context);
