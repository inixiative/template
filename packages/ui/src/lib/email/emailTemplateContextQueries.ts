/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import {
  emailTemplateDelete,
  emailTemplateUpdate,
  type MeReadManyEmailTemplatesData,
  meCreateEmailTemplate,
  mePreflightEmailTemplate,
  mePreviewEmailTemplate,
  meReadManyEmailTemplates,
  meReadManyEmailTemplatesQueryKey,
  meRuleSurfaceEmailTemplate,
  organizationCreateEmailTemplate,
  organizationPreflightEmailTemplate,
  organizationPreviewEmailTemplate,
  organizationReadManyEmailTemplates,
  organizationReadManyEmailTemplatesQueryKey,
  organizationRuleSurfaceEmailTemplate,
  spaceCreateEmailTemplate,
  spacePreflightEmailTemplate,
  spacePreviewEmailTemplate,
  spaceReadManyEmailTemplates,
  spaceReadManyEmailTemplatesQueryKey,
  spaceRuleSurfaceEmailTemplate,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { makeContextQueries } from '@template/ui/lib/makeContextQueries';

export type EmailTemplateListQuery = NonNullable<MeReadManyEmailTemplatesData['query']>;
type ReadManyOptions = Parameters<typeof meReadManyEmailTemplates>[0];
type CreateOptions = Parameters<typeof meCreateEmailTemplate>[0];
type PreviewOptions = Parameters<typeof mePreviewEmailTemplate>[0];
type PreflightOptions = Parameters<typeof mePreflightEmailTemplate>[0];
type RuleSurfaceOptions = Parameters<typeof meRuleSurfaceEmailTemplate>[0];

const updateEmailTemplate = apiMutation((opts: Parameters<typeof emailTemplateUpdate>[0]) =>
  emailTemplateUpdate({ ...opts, throwOnError: true }),
);

const deleteEmailTemplate = apiMutation((opts: Parameters<typeof emailTemplateDelete>[0]) =>
  emailTemplateDelete({ ...opts, throwOnError: true }),
);

const ownerQueries = (
  readManyQueryKey: (query?: EmailTemplateListQuery) => QueryKey,
  readMany: (opts: ReadManyOptions) => ReturnType<typeof meReadManyEmailTemplates<true>>,
  create: (opts: CreateOptions) => ReturnType<typeof meCreateEmailTemplate<true>>,
  preview: (opts: PreviewOptions) => ReturnType<typeof mePreviewEmailTemplate<true>>,
  preflight: (opts: PreflightOptions) => ReturnType<typeof mePreflightEmailTemplate<true>>,
  ruleSurface: (opts: RuleSurfaceOptions) => ReturnType<typeof meRuleSurfaceEmailTemplate<true>>,
) => ({
  readManyQueryKey,
  readMany: apiMutation(readMany),
  create: apiMutation(create),
  update: updateEmailTemplate,
  delete: deleteEmailTemplate,
  preview: apiMutation(preview),
  preflight: apiMutation(preflight),
  ruleSurface: apiMutation(ruleSurface),
});

export const emailTemplateContextQueries = makeContextQueries()({
  user: () =>
    ownerQueries(
      (query) => meReadManyEmailTemplatesQueryKey({ query }),
      (opts) => meReadManyEmailTemplates({ ...opts, throwOnError: true }),
      (opts) => meCreateEmailTemplate({ ...opts, throwOnError: true }),
      (opts) => mePreviewEmailTemplate({ ...opts, throwOnError: true }),
      (opts) => mePreflightEmailTemplate({ ...opts, throwOnError: true }),
      (opts) => meRuleSurfaceEmailTemplate({ ...opts, throwOnError: true }),
    ),
  organization: ({ organization }) => {
    const path = { id: organization.id };
    return ownerQueries(
      (query) => organizationReadManyEmailTemplatesQueryKey({ path, query }),
      (opts) => organizationReadManyEmailTemplates({ ...opts, path, throwOnError: true }),
      (opts) => organizationCreateEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => organizationPreviewEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => organizationPreflightEmailTemplate({ ...opts, path, throwOnError: true }),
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
      (opts) => spacePreflightEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => spaceRuleSurfaceEmailTemplate({ ...opts, path, throwOnError: true }),
    );
  },
});
