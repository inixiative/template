/**
 * @atlas
 * @kind query
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type { IntegrationOwnerModel } from '@template/db';
import {
  type MeReadManyIntegrationFamiliesData,
  meCreateIntegrationFamily,
  meReadManyIntegrationFamilies,
  meReadManyIntegrationFamiliesQueryKey,
  organizationCreateIntegrationFamily,
  organizationReadManyIntegrationFamilies,
  organizationReadManyIntegrationFamiliesQueryKey,
  organizationUserCreateIntegrationFamily,
  organizationUserReadManyIntegrationFamilies,
  organizationUserReadManyIntegrationFamiliesQueryKey,
  spaceCreateIntegrationFamily,
  spaceReadManyIntegrationFamilies,
  spaceReadManyIntegrationFamiliesQueryKey,
  spaceUserCreateIntegrationFamily,
  spaceUserReadManyIntegrationFamilies,
  spaceUserReadManyIntegrationFamiliesQueryKey,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { makeContextQueries } from '@template/ui/lib/makeContextQueries';
import {
  type MyMembershipOwnership,
  myOrganizationUserOrThrow,
  mySpaceUserOrThrow,
} from '@template/ui/lib/myMembership';

export type IntegrationFamilyListQuery = NonNullable<MeReadManyIntegrationFamiliesData['query']>;
type ReadManyOptions = Parameters<typeof meReadManyIntegrationFamilies>[0];
type CreateOptions = Parameters<typeof meCreateIntegrationFamily>[0];

const ownerQueries = (
  ownerModel: IntegrationOwnerModel,
  readManyQueryKey: (query?: IntegrationFamilyListQuery) => QueryKey,
  readMany: (opts: ReadManyOptions) => ReturnType<typeof meReadManyIntegrationFamilies<true>>,
  create: (opts: CreateOptions) => ReturnType<typeof meCreateIntegrationFamily<true>>,
) => ({
  owner: { ownerModel },
  readManyQueryKey,
  readMany: apiMutation(readMany),
  create: apiMutation(create),
});

export const integrationFamilyContextQueries = makeContextQueries<MyMembershipOwnership>()({
  user: () =>
    ownerQueries(
      'User',
      (query) => meReadManyIntegrationFamiliesQueryKey({ query }),
      (opts) => meReadManyIntegrationFamilies({ ...opts, throwOnError: true }),
      (opts) => meCreateIntegrationFamily({ ...opts, throwOnError: true }),
    ),
  organization: ({ organization }, ownership) => {
    if (!ownership?.ownedByMyMembership) {
      const path = { id: organization.id };
      return ownerQueries(
        'Organization',
        (query) => organizationReadManyIntegrationFamiliesQueryKey({ path, query }),
        (opts) => organizationReadManyIntegrationFamilies({ ...opts, path, throwOnError: true }),
        (opts) => organizationCreateIntegrationFamily({ ...opts, path, throwOnError: true }),
      );
    }
    const path = { id: myOrganizationUserOrThrow(organization.id).id };
    return ownerQueries(
      'OrganizationUser',
      (query) => organizationUserReadManyIntegrationFamiliesQueryKey({ path, query }),
      (opts) => organizationUserReadManyIntegrationFamilies({ ...opts, path, throwOnError: true }),
      (opts) => organizationUserCreateIntegrationFamily({ ...opts, path, throwOnError: true }),
    );
  },
  space: ({ space }, ownership) => {
    if (!ownership?.ownedByMyMembership) {
      const path = { id: space.id };
      return ownerQueries(
        'Space',
        (query) => spaceReadManyIntegrationFamiliesQueryKey({ path, query }),
        (opts) => spaceReadManyIntegrationFamilies({ ...opts, path, throwOnError: true }),
        (opts) => spaceCreateIntegrationFamily({ ...opts, path, throwOnError: true }),
      );
    }
    const path = { id: mySpaceUserOrThrow(space.id).id };
    return ownerQueries(
      'SpaceUser',
      (query) => spaceUserReadManyIntegrationFamiliesQueryKey({ path, query }),
      (opts) => spaceUserReadManyIntegrationFamilies({ ...opts, path, throwOnError: true }),
      (opts) => spaceUserCreateIntegrationFamily({ ...opts, path, throwOnError: true }),
    );
  },
});
