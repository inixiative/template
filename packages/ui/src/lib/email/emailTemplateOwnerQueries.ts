/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type {
  MeReadManyEmailTemplatesData,
  meCreateEmailTemplate,
  mePreviewEmailTemplate,
  meReadManyEmailTemplates,
  meRuleSurfaceEmailTemplate,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { emailTemplateByIdQueries } from '@template/ui/lib/email/emailTemplateByIdQueries';

export type EmailTemplateListQuery = NonNullable<MeReadManyEmailTemplatesData['query']>;
export type EmailTemplateReadManyOptions = Parameters<typeof meReadManyEmailTemplates>[0];
export type EmailTemplateCreateOptions = Parameters<typeof meCreateEmailTemplate>[0];
export type EmailTemplatePreviewOptions = Parameters<typeof mePreviewEmailTemplate>[0];
export type EmailTemplateRuleSurfaceOptions = Parameters<typeof meRuleSurfaceEmailTemplate>[0];

export const emailTemplateOwnerQueries = (
  readManyQueryKey: (query?: EmailTemplateListQuery) => QueryKey,
  readMany: (
    opts: EmailTemplateReadManyOptions,
  ) => ReturnType<typeof meReadManyEmailTemplates<true>>,
  create: (opts: EmailTemplateCreateOptions) => ReturnType<typeof meCreateEmailTemplate<true>>,
  preview: (opts: EmailTemplatePreviewOptions) => ReturnType<typeof mePreviewEmailTemplate<true>>,
  ruleSurface: (
    opts: EmailTemplateRuleSurfaceOptions,
  ) => ReturnType<typeof meRuleSurfaceEmailTemplate<true>>,
) => ({
  readManyQueryKey,
  readMany: apiMutation(readMany),
  create: apiMutation(create),
  ...emailTemplateByIdQueries,
  preview: apiMutation(preview),
  ruleSurface: apiMutation(ruleSurface),
});

export type EmailTemplateQueries = ReturnType<typeof emailTemplateOwnerQueries>;
