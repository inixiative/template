/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import {
  type EmailTemplateDeleteImpactResponse,
  type EmailTemplatePreview,
  type EmailTemplateReadResponse,
  emailTemplateDelete,
  emailTemplateDeleteImpact,
  emailTemplateUpdate,
  type MeCreateEmailTemplateData,
  type MePreviewEmailTemplateData,
  type MeReadManyEmailTemplatesResponse,
  meCreateEmailTemplate,
  mePreviewEmailTemplate,
  meReadLensEmailTemplate,
  meReadLensEmailTemplateQueryKey,
  meReadManyEmailTemplates,
  meReadManyEmailTemplatesQueryKey,
  organizationCreateEmailTemplate,
  organizationPreviewEmailTemplate,
  organizationReadLensEmailTemplate,
  organizationReadLensEmailTemplateQueryKey,
  organizationReadManyEmailTemplates,
  organizationReadManyEmailTemplatesQueryKey,
  organizationUserCreateEmailTemplate,
  organizationUserPreviewEmailTemplate,
  organizationUserReadLensEmailTemplate,
  organizationUserReadLensEmailTemplateQueryKey,
  organizationUserReadManyEmailTemplates,
  organizationUserReadManyEmailTemplatesQueryKey,
  spaceCreateEmailTemplate,
  spacePreviewEmailTemplate,
  spaceReadLensEmailTemplate,
  spaceReadLensEmailTemplateQueryKey,
  spaceReadManyEmailTemplates,
  spaceReadManyEmailTemplatesQueryKey,
  spaceUserCreateEmailTemplate,
  spaceUserPreviewEmailTemplate,
  spaceUserReadLensEmailTemplate,
  spaceUserReadLensEmailTemplateQueryKey,
  spaceUserReadManyEmailTemplates,
  spaceUserReadManyEmailTemplatesQueryKey,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import {
  contextTypeToOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { type NormalizedLensData, normalizeLens } from '@template/ui/lib/email/normalizeLens';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';
import { myOrganizationUser, mySpaceUser } from '@template/ui/lib/myMembership';

export type EmailTemplateRecord = EmailTemplateReadResponse['data'];
export type EmailTemplateCreateBody = MeCreateEmailTemplateData['body'];
export type EmailTemplateUpdateBody = NonNullable<
  Parameters<typeof emailTemplateUpdate>[0]
>['body'];
export type EmailTemplatePreviewBody = MePreviewEmailTemplateData['body'];

export type EmailTemplateLensData = NormalizedLensData;

export type EmailTemplateQueries = {
  list: QuerySlot<MeReadManyEmailTemplatesResponse>;
  create: (body: EmailTemplateCreateBody) => Promise<EmailTemplateRecord>;
  update: (id: string, body: EmailTemplateUpdateBody) => Promise<EmailTemplateRecord>;
  delete: (id: string) => Promise<void>;
  deleteImpact: (id: string) => Promise<EmailTemplateDeleteImpactResponse>;
  readLens: (slug: string, locale?: string) => QuerySlot<EmailTemplateLensData>;
  preview: (body: EmailTemplatePreviewBody) => QuerySlot<EmailTemplatePreview>;
};

const sharedMutations = {
  update: async (id: string, body: EmailTemplateUpdateBody) =>
    (await apiMutation(emailTemplateUpdate<true>)({ path: { id }, body })).data,
  delete: async (id: string) => {
    await apiMutation(emailTemplateDelete<true>)({ path: { id } });
  },
  deleteImpact: async (id: string) =>
    (await apiMutation(emailTemplateDeleteImpact<true>)({ path: { id } })).data,
};

const buildEmailTemplateOwnerQueries = (config: {
  ownerModel: OwnerModel;
  ownerId: string;
  listQueryKey: QueryKey;
  listQueryFn: QuerySlot<MeReadManyEmailTemplatesResponse>['queryFn'];
  create: (body: EmailTemplateCreateBody) => Promise<EmailTemplateRecord>;
  readLensQueryKey: (slug: string, locale?: string) => QueryKey;
  readLensQueryFn: QuerySlot<{
    data: { source: unknown; sourceValues: unknown; decoration: unknown };
  }>['queryFn'];
  previewFn: (
    body: EmailTemplatePreviewBody,
    signal?: AbortSignal,
  ) => Promise<EmailTemplatePreview>;
}): EmailTemplateQueries => ({
  list: { queryKey: config.listQueryKey, queryFn: config.listQueryFn },
  create: config.create,
  ...sharedMutations,
  readLens: (slug, locale) => ({
    queryKey: config.readLensQueryKey(slug, locale),
    queryFn: async (ctx) => normalizeLens((await config.readLensQueryFn(ctx)).data),
  }),
  preview: (body) => ({
    queryKey: ['emailTemplatePreview', config.ownerModel, config.ownerId, body] as const,
    queryFn: ({ signal }) => config.previewFn(body, signal),
  }),
});

export const emailTemplateQueries = makeContextQueries<{
  ownerModel?: OwnerModel;
}>()<EmailTemplateQueries>({
  user: ({ user }, options) => {
    contextTypeToOwnerModel('user', options?.ownerModel);
    return buildEmailTemplateOwnerQueries({
      ownerModel: 'User',
      ownerId: user.id,
      listQueryKey: meReadManyEmailTemplatesQueryKey(),
      listQueryFn: apiQuery(meReadManyEmailTemplates<true>),
      create: async (body) => (await apiMutation(meCreateEmailTemplate<true>)({ body })).data,
      readLensQueryKey: (slug, locale) =>
        meReadLensEmailTemplateQueryKey({ query: { slug, locale } }),
      readLensQueryFn: apiQuery(meReadLensEmailTemplate<true>),
      previewFn: async (body, signal) =>
        (await apiMutation(mePreviewEmailTemplate<true>)({ body, signal })).data,
    });
  },
  organization: ({ organization }, options) => {
    if (contextTypeToOwnerModel('organization', options?.ownerModel) === 'Organization') {
      const path = { id: organization.id };
      return buildEmailTemplateOwnerQueries({
        ownerModel: 'Organization',
        ownerId: organization.id,
        listQueryKey: organizationReadManyEmailTemplatesQueryKey({ path }),
        listQueryFn: apiQuery(organizationReadManyEmailTemplates<true>),
        create: async (body) =>
          (await apiMutation(organizationCreateEmailTemplate<true>)({ path, body })).data,
        readLensQueryKey: (slug, locale) =>
          organizationReadLensEmailTemplateQueryKey({ path, query: { slug, locale } }),
        readLensQueryFn: apiQuery(organizationReadLensEmailTemplate<true>),
        previewFn: async (body, signal) =>
          (await apiMutation(organizationPreviewEmailTemplate<true>)({ path, body, signal })).data,
      });
    }
    const path = { id: myOrganizationUser(organization.id).id };
    return buildEmailTemplateOwnerQueries({
      ownerModel: 'OrganizationUser',
      ownerId: path.id,
      listQueryKey: organizationUserReadManyEmailTemplatesQueryKey({ path }),
      listQueryFn: apiQuery(organizationUserReadManyEmailTemplates<true>),
      create: async (body) =>
        (await apiMutation(organizationUserCreateEmailTemplate<true>)({ path, body })).data,
      readLensQueryKey: (slug, locale) =>
        organizationUserReadLensEmailTemplateQueryKey({ path, query: { slug, locale } }),
      readLensQueryFn: apiQuery(organizationUserReadLensEmailTemplate<true>),
      previewFn: async (body, signal) =>
        (await apiMutation(organizationUserPreviewEmailTemplate<true>)({ path, body, signal }))
          .data,
    });
  },
  space: ({ space }, options) => {
    if (contextTypeToOwnerModel('space', options?.ownerModel) === 'Space') {
      const path = { id: space.id };
      return buildEmailTemplateOwnerQueries({
        ownerModel: 'Space',
        ownerId: space.id,
        listQueryKey: spaceReadManyEmailTemplatesQueryKey({ path }),
        listQueryFn: apiQuery(spaceReadManyEmailTemplates<true>),
        create: async (body) =>
          (await apiMutation(spaceCreateEmailTemplate<true>)({ path, body })).data,
        readLensQueryKey: (slug, locale) =>
          spaceReadLensEmailTemplateQueryKey({ path, query: { slug, locale } }),
        readLensQueryFn: apiQuery(spaceReadLensEmailTemplate<true>),
        previewFn: async (body, signal) =>
          (await apiMutation(spacePreviewEmailTemplate<true>)({ path, body, signal })).data,
      });
    }
    const path = { id: mySpaceUser(space.id).id };
    return buildEmailTemplateOwnerQueries({
      ownerModel: 'SpaceUser',
      ownerId: path.id,
      listQueryKey: spaceUserReadManyEmailTemplatesQueryKey({ path }),
      listQueryFn: apiQuery(spaceUserReadManyEmailTemplates<true>),
      create: async (body) =>
        (await apiMutation(spaceUserCreateEmailTemplate<true>)({ path, body })).data,
      readLensQueryKey: (slug, locale) =>
        spaceUserReadLensEmailTemplateQueryKey({ path, query: { slug, locale } }),
      readLensQueryFn: apiQuery(spaceUserReadLensEmailTemplate<true>),
      previewFn: async (body, signal) =>
        (await apiMutation(spaceUserPreviewEmailTemplate<true>)({ path, body, signal })).data,
    });
  },
});
