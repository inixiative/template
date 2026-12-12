/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import {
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
import { emailTemplateOwnerQueries } from '@template/ui/lib/email/emailTemplateOwnerQueries';
import { makeContextQueries } from '@template/ui/lib/makeContextQueries';

export const emailTemplateContextQueries = makeContextQueries()({
  user: () =>
    emailTemplateOwnerQueries(
      (query) => meReadManyEmailTemplatesQueryKey({ query }),
      (opts) => meReadManyEmailTemplates({ ...opts, throwOnError: true }),
      (opts) => meCreateEmailTemplate({ ...opts, throwOnError: true }),
      (opts) => mePreviewEmailTemplate({ ...opts, throwOnError: true }),
      (opts) => meRuleSurfaceEmailTemplate({ ...opts, throwOnError: true }),
    ),
  organization: ({ organization }) => {
    const path = { id: organization.id };
    return emailTemplateOwnerQueries(
      (query) => organizationReadManyEmailTemplatesQueryKey({ path, query }),
      (opts) => organizationReadManyEmailTemplates({ ...opts, path, throwOnError: true }),
      (opts) => organizationCreateEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => organizationPreviewEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => organizationRuleSurfaceEmailTemplate({ ...opts, path, throwOnError: true }),
    );
  },
  space: ({ space }) => {
    const path = { id: space.id };
    return emailTemplateOwnerQueries(
      (query) => spaceReadManyEmailTemplatesQueryKey({ path, query }),
      (opts) => spaceReadManyEmailTemplates({ ...opts, path, throwOnError: true }),
      (opts) => spaceCreateEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => spacePreviewEmailTemplate({ ...opts, path, throwOnError: true }),
      (opts) => spaceRuleSurfaceEmailTemplate({ ...opts, path, throwOnError: true }),
    );
  },
});
