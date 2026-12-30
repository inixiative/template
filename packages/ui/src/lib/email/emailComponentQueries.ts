/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import {
  type EmailComponentDeleteImpactResponse,
  type EmailComponentReadResponse,
  emailComponentDelete,
  emailComponentDeleteImpact,
  emailComponentUpdate,
  type MeCreateEmailComponentData,
  type MeReadManyEmailComponentsResponse,
  meCreateEmailComponent,
  meReadManyEmailComponents,
  meReadManyEmailComponentsQueryKey,
  organizationCreateEmailComponent,
  organizationReadManyEmailComponents,
  organizationReadManyEmailComponentsQueryKey,
  organizationUserCreateEmailComponent,
  organizationUserReadManyEmailComponents,
  organizationUserReadManyEmailComponentsQueryKey,
  spaceCreateEmailComponent,
  spaceReadManyEmailComponents,
  spaceReadManyEmailComponentsQueryKey,
  spaceUserCreateEmailComponent,
  spaceUserReadManyEmailComponents,
  spaceUserReadManyEmailComponentsQueryKey,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import {
  contextTypeToOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';
import { myOrganizationUser, mySpaceUser } from '@template/ui/lib/myMembership';

export type EmailComponentRecord = EmailComponentReadResponse['data'];
export type EmailComponentCreateBody = MeCreateEmailComponentData['body'];
export type EmailComponentUpdateBody = NonNullable<
  Parameters<typeof emailComponentUpdate>[0]
>['body'];

export type EmailComponentQueries = {
  list: QuerySlot<MeReadManyEmailComponentsResponse>;
  create: (body: EmailComponentCreateBody) => Promise<EmailComponentRecord>;
  update: (id: string, body: EmailComponentUpdateBody) => Promise<EmailComponentRecord>;
  delete: (id: string) => Promise<void>;
  deleteImpact: (id: string) => Promise<EmailComponentDeleteImpactResponse>;
};

const sharedMutations = {
  update: async (id: string, body: EmailComponentUpdateBody) =>
    (await apiMutation(emailComponentUpdate<true>)({ path: { id }, body })).data,
  delete: async (id: string) => {
    await apiMutation(emailComponentDelete<true>)({ path: { id } });
  },
  deleteImpact: async (id: string) =>
    (await apiMutation(emailComponentDeleteImpact<true>)({ path: { id } })).data,
};

const buildEmailComponentOwnerQueries = (
  listQueryKey: QueryKey,
  listQueryFn: QuerySlot<MeReadManyEmailComponentsResponse>['queryFn'],
  create: (body: EmailComponentCreateBody) => Promise<EmailComponentRecord>,
): EmailComponentQueries => ({
  list: { queryKey: listQueryKey, queryFn: listQueryFn },
  create,
  ...sharedMutations,
});

export const emailComponentQueries = makeContextQueries<{
  ownerModel?: OwnerModel;
}>()<EmailComponentQueries>({
  user: (_args, options) => {
    contextTypeToOwnerModel('user', options?.ownerModel);
    return buildEmailComponentOwnerQueries(
      meReadManyEmailComponentsQueryKey(),
      apiQuery(meReadManyEmailComponents<true>),
      async (body) => (await apiMutation(meCreateEmailComponent<true>)({ body })).data,
    );
  },
  organization: ({ organization }, options) => {
    if (contextTypeToOwnerModel('organization', options?.ownerModel) === 'Organization') {
      const path = { id: organization.id };
      return buildEmailComponentOwnerQueries(
        organizationReadManyEmailComponentsQueryKey({ path }),
        apiQuery(organizationReadManyEmailComponents<true>),
        async (body) =>
          (await apiMutation(organizationCreateEmailComponent<true>)({ path, body })).data,
      );
    }
    const path = { id: myOrganizationUser(organization.id).id };
    return buildEmailComponentOwnerQueries(
      organizationUserReadManyEmailComponentsQueryKey({ path }),
      apiQuery(organizationUserReadManyEmailComponents<true>),
      async (body) =>
        (await apiMutation(organizationUserCreateEmailComponent<true>)({ path, body })).data,
    );
  },
  space: ({ space }, options) => {
    if (contextTypeToOwnerModel('space', options?.ownerModel) === 'Space') {
      const path = { id: space.id };
      return buildEmailComponentOwnerQueries(
        spaceReadManyEmailComponentsQueryKey({ path }),
        apiQuery(spaceReadManyEmailComponents<true>),
        async (body) => (await apiMutation(spaceCreateEmailComponent<true>)({ path, body })).data,
      );
    }
    const path = { id: mySpaceUser(space.id).id };
    return buildEmailComponentOwnerQueries(
      spaceUserReadManyEmailComponentsQueryKey({ path }),
      apiQuery(spaceUserReadManyEmailComponents<true>),
      async (body) => (await apiMutation(spaceUserCreateEmailComponent<true>)({ path, body })).data,
    );
  },
});
