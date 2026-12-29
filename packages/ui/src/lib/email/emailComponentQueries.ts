/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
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
  spaceCreateEmailComponent,
  spaceReadManyEmailComponents,
  spaceReadManyEmailComponentsQueryKey,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';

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

export const emailComponentQueries = makeContextQueries()<EmailComponentQueries>({
  user: () => ({
    list: {
      queryKey: meReadManyEmailComponentsQueryKey(),
      queryFn: apiQuery(meReadManyEmailComponents<true>),
    },
    create: async (body) => (await apiMutation(meCreateEmailComponent<true>)({ body })).data,
    ...sharedMutations,
  }),
  organization: ({ organization }) => {
    const path = { id: organization.id };
    return {
      list: {
        queryKey: organizationReadManyEmailComponentsQueryKey({ path }),
        queryFn: apiQuery(organizationReadManyEmailComponents<true>),
      },
      create: async (body) =>
        (await apiMutation(organizationCreateEmailComponent<true>)({ path, body })).data,
      ...sharedMutations,
    };
  },
  space: ({ space }) => {
    const path = { id: space.id };
    return {
      list: {
        queryKey: spaceReadManyEmailComponentsQueryKey({ path }),
        queryFn: apiQuery(spaceReadManyEmailComponents<true>),
      },
      create: async (body) =>
        (await apiMutation(spaceCreateEmailComponent<true>)({ path, body })).data,
      ...sharedMutations,
    };
  },
});
