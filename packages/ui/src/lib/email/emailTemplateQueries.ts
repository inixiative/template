/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import {
  type EmailTemplateReadResponse,
  type MePreviewEmailTemplateData,
  type MePreviewEmailTemplateResponse,
  type MeReadLensEmailTemplateData,
  type MeReadLensEmailTemplateResponse,
  type MeReadManyEmailTemplatesResponse,
  mePreviewEmailTemplate,
  meReadLensEmailTemplate,
  meReadLensEmailTemplateQueryKey,
  meReadManyEmailTemplates,
  meReadManyEmailTemplatesQueryKey,
  organizationPreviewEmailTemplate,
  organizationReadLensEmailTemplate,
  organizationReadLensEmailTemplateQueryKey,
  organizationReadManyEmailTemplates,
  organizationReadManyEmailTemplatesQueryKey,
  spacePreviewEmailTemplate,
  spaceReadLensEmailTemplate,
  spaceReadLensEmailTemplateQueryKey,
  spaceReadManyEmailTemplates,
  spaceReadManyEmailTemplatesQueryKey,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';

type EmailTemplateQueries = {
  owner: Pick<
    EmailTemplateReadResponse['data'],
    'ownerModel' | 'userId' | 'organizationId' | 'spaceId'
  >;
  list: QuerySlot<MeReadManyEmailTemplatesResponse>;
  lens: (query: MeReadLensEmailTemplateData['query']) => QuerySlot<MeReadLensEmailTemplateResponse>;
  preview: (
    body: MePreviewEmailTemplateData['body'],
    signal: AbortSignal,
  ) => Promise<MePreviewEmailTemplateResponse>;
};

export const emailTemplateQueries = makeContextQueries()<EmailTemplateQueries>({
  user: ({ user }) => ({
    owner: { ownerModel: 'User', userId: user.id, organizationId: null, spaceId: null },
    list: {
      queryKey: meReadManyEmailTemplatesQueryKey(),
      queryFn: apiQuery(meReadManyEmailTemplates<true>),
    },
    lens: (query) => ({
      queryKey: meReadLensEmailTemplateQueryKey({ query }),
      queryFn: apiQuery(meReadLensEmailTemplate<true>),
    }),
    preview: (body, signal) => apiMutation(mePreviewEmailTemplate<true>)({ body, signal }),
  }),
  organization: ({ organization }) => ({
    owner: {
      ownerModel: 'Organization',
      organizationId: organization.id,
      userId: null,
      spaceId: null,
    },
    list: {
      queryKey: organizationReadManyEmailTemplatesQueryKey({ path: { id: organization.id } }),
      queryFn: apiQuery(organizationReadManyEmailTemplates<true>),
    },
    lens: (query) => ({
      queryKey: organizationReadLensEmailTemplateQueryKey({ path: { id: organization.id }, query }),
      queryFn: apiQuery(organizationReadLensEmailTemplate<true>),
    }),
    preview: (body, signal) =>
      apiMutation(organizationPreviewEmailTemplate<true>)({
        path: { id: organization.id },
        body,
        signal,
      }),
  }),
  space: ({ space }) => ({
    owner: {
      ownerModel: 'Space',
      spaceId: space.id,
      userId: null,
      organizationId: space.organizationId,
    },
    list: {
      queryKey: spaceReadManyEmailTemplatesQueryKey({ path: { id: space.id } }),
      queryFn: apiQuery(spaceReadManyEmailTemplates<true>),
    },
    lens: (query) => ({
      queryKey: spaceReadLensEmailTemplateQueryKey({ path: { id: space.id }, query }),
      queryFn: apiQuery(spaceReadLensEmailTemplate<true>),
    }),
    preview: (body, signal) =>
      apiMutation(spacePreviewEmailTemplate<true>)({ path: { id: space.id }, body, signal }),
  }),
});
