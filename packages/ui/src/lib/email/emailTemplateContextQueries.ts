/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import {
  type MeReadManyEmailTemplatesData,
  meCreateEmailTemplate,
  mePreviewEmailTemplate,
  meReadManyEmailTemplates,
  meReadManyEmailTemplatesQueryKey,
  meRuleSurfaceEmailTemplate,
  organizationCreateEmailTemplate,
  organizationPreviewEmailTemplate,
  organizationReadManyEmailTemplates,
  organizationReadManyEmailTemplatesQueryKey,
  organizationRuleSurfaceEmailTemplate,
  spaceCreateEmailTemplate,
  spacePreviewEmailTemplate,
  spaceReadManyEmailTemplates,
  spaceReadManyEmailTemplatesQueryKey,
  spaceRuleSurfaceEmailTemplate,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { emailTemplateByIdQueries } from '@template/ui/lib/email/emailTemplateByIdQueries';
import { makeContextQueries } from '@template/ui/lib/makeContextQueries';

export type EmailTemplateListQuery = NonNullable<MeReadManyEmailTemplatesData['query']>;
export type EmailTemplateReadManyOptions = Parameters<typeof meReadManyEmailTemplates>[0];
export type EmailTemplateCreateOptions = Parameters<typeof meCreateEmailTemplate>[0];
export type EmailTemplatePreviewOptions = Parameters<typeof mePreviewEmailTemplate>[0];
export type EmailTemplateRuleSurfaceOptions = Parameters<typeof meRuleSurfaceEmailTemplate>[0];

const ownerQueries = (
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

export type EmailTemplateQueries = ReturnType<typeof ownerQueries>;

export const emailTemplateContextQueries = makeContextQueries()({
  user: () =>
    ownerQueries(
      (query) => meReadManyEmailTemplatesQueryKey({ query }),
      (opts) => meReadManyEmailTemplates({ ...opts, throwOnError: true }),
      (opts) => meCreateEmailTemplate({ ...opts, throwOnError: true }),
      (opts) => mePreviewEmailTemplate({ ...opts, throwOnError: true }),
      (opts) => meRuleSurfaceEmailTemplate({ ...opts, throwOnError: true }),
    ),
  organization: ({ organization }) => {
    const path = { id: organization.id };
    return ownerQueries(
      (query) => organizationReadManyEmailTemplatesQueryKey({ path, query }),
      (opts) => organizationReadManyEmailTemplates({ ...opts, path, throwOnError: true }),
      (opts) => organizationCreateEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => organizationPreviewEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => organizationRuleSurfaceEmailTemplate({ ...opts, path, throwOnError: true }),
    );
  },
  space: ({ space }) => {
    const path = { id: space.id };
    return ownerQueries(
      (query) => spaceReadManyEmailTemplatesQueryKey({ path, query }),
      (opts) => spaceReadManyEmailTemplates({ ...opts, path, throwOnError: true }),
      (opts) => spaceCreateEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => spacePreviewEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => spaceRuleSurfaceEmailTemplate({ ...opts, path, throwOnError: true }),
    );
  },
});
