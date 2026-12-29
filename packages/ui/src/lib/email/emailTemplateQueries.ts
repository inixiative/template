/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { SourceValues } from '@inixiative/json-rules';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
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
  spaceCreateEmailTemplate,
  spacePreviewEmailTemplate,
  spaceReadLensEmailTemplate,
  spaceReadLensEmailTemplateQueryKey,
  spaceReadManyEmailTemplates,
  spaceReadManyEmailTemplatesQueryKey,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';

export type EmailTemplateRecord = EmailTemplateReadResponse['data'];
export type EmailTemplateCreateBody = MeCreateEmailTemplateData['body'];
export type EmailTemplateUpdateBody = NonNullable<
  Parameters<typeof emailTemplateUpdate>[0]
>['body'];
export type EmailTemplatePreviewBody = MePreviewEmailTemplateData['body'];

export type EmailTemplateLensData = {
  source: RuleBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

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

const normalizeLens = (raw: {
  source: unknown;
  sourceValues: unknown;
  decoration: unknown;
}): EmailTemplateLensData => ({
  source: raw.source as RuleBuilderSource,
  sourceValues: raw.sourceValues as SourceValues[],
  decoration: raw.decoration as Decoration,
});

export const emailTemplateQueries = makeContextQueries()<EmailTemplateQueries>({
  user: ({ user }) => ({
    list: {
      queryKey: meReadManyEmailTemplatesQueryKey(),
      queryFn: apiQuery(meReadManyEmailTemplates<true>),
    },
    create: async (body) => (await apiMutation(meCreateEmailTemplate<true>)({ body })).data,
    ...sharedMutations,
    readLens: (slug, locale) => ({
      queryKey: meReadLensEmailTemplateQueryKey({ query: { slug, locale } }),
      queryFn: async (ctx) =>
        normalizeLens((await apiQuery(meReadLensEmailTemplate<true>)(ctx)).data),
    }),
    preview: (body) => ({
      queryKey: ['emailTemplatePreview', 'user', user.id, body] as const,
      queryFn: async ({ signal }) =>
        (await apiMutation(mePreviewEmailTemplate<true>)({ body, signal })).data,
    }),
  }),
  organization: ({ organization }) => {
    const path = { id: organization.id };
    return {
      list: {
        queryKey: organizationReadManyEmailTemplatesQueryKey({ path }),
        queryFn: apiQuery(organizationReadManyEmailTemplates<true>),
      },
      create: async (body) =>
        (await apiMutation(organizationCreateEmailTemplate<true>)({ path, body })).data,
      ...sharedMutations,
      readLens: (slug, locale) => ({
        queryKey: organizationReadLensEmailTemplateQueryKey({ path, query: { slug, locale } }),
        queryFn: async (ctx) =>
          normalizeLens((await apiQuery(organizationReadLensEmailTemplate<true>)(ctx)).data),
      }),
      preview: (body) => ({
        queryKey: ['emailTemplatePreview', 'organization', organization.id, body] as const,
        queryFn: async ({ signal }) =>
          (await apiMutation(organizationPreviewEmailTemplate<true>)({ path, body, signal })).data,
      }),
    };
  },
  space: ({ space }) => {
    const path = { id: space.id };
    return {
      list: {
        queryKey: spaceReadManyEmailTemplatesQueryKey({ path }),
        queryFn: apiQuery(spaceReadManyEmailTemplates<true>),
      },
      create: async (body) =>
        (await apiMutation(spaceCreateEmailTemplate<true>)({ path, body })).data,
      ...sharedMutations,
      readLens: (slug, locale) => ({
        queryKey: spaceReadLensEmailTemplateQueryKey({ path, query: { slug, locale } }),
        queryFn: async (ctx) =>
          normalizeLens((await apiQuery(spaceReadLensEmailTemplate<true>)(ctx)).data),
      }),
      preview: (body) => ({
        queryKey: ['emailTemplatePreview', 'space', space.id, body] as const,
        queryFn: async ({ signal }) =>
          (await apiMutation(spacePreviewEmailTemplate<true>)({ path, body, signal })).data,
      }),
    };
  },
});
