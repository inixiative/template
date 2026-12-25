/**
 * @atlas
 * @kind query
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import {
  type MeReadManyBillingAccountsData,
  type MeReadManyBillingAccountsResponse,
  meCreateBillingAccount,
  meReadManyBillingAccounts,
  meReadManyBillingAccountsQueryKey,
  organizationCreateBillingAccount,
  organizationReadManyBillingAccounts,
  organizationReadManyBillingAccountsQueryKey,
  organizationUserCreateBillingAccount,
  organizationUserReadManyBillingAccounts,
  organizationUserReadManyBillingAccountsQueryKey,
  spaceCreateBillingAccount,
  spaceReadManyBillingAccounts,
  spaceReadManyBillingAccountsQueryKey,
  spaceUserCreateBillingAccount,
  spaceUserReadManyBillingAccounts,
  spaceUserReadManyBillingAccountsQueryKey,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { makeContextQueries } from '@template/ui/lib/makeContextQueries';
import {
  type MyMembershipOwnership,
  myOrganizationUser,
  mySpaceUser,
} from '@template/ui/lib/myMembership';

export type BillingAccountListQuery = NonNullable<MeReadManyBillingAccountsData['query']>;
type ReadManyOptions = Parameters<typeof meReadManyBillingAccounts>[0];
type CreateOptions = Parameters<typeof meCreateBillingAccount>[0];

type BillingAccountOwner = Pick<
  MeReadManyBillingAccountsResponse['data'][number],
  'ownerModel' | 'userId' | 'organizationId' | 'spaceId'
>;

const ownerQueries = (
  owner: Pick<BillingAccountOwner, 'ownerModel'> & Partial<BillingAccountOwner>,
  readManyQueryKey: (query?: BillingAccountListQuery) => QueryKey,
  readMany: (opts: ReadManyOptions) => ReturnType<typeof meReadManyBillingAccounts<true>>,
  create: (opts: CreateOptions) => ReturnType<typeof meCreateBillingAccount<true>>,
) => ({
  owner: { userId: null, organizationId: null, spaceId: null, ...owner },
  readManyQueryKey,
  readMany: apiMutation(readMany),
  create: apiMutation(create),
});

export const billingAccountContextQueries = makeContextQueries<MyMembershipOwnership>()({
  user: ({ user }) =>
    ownerQueries(
      { ownerModel: 'User', userId: user.id },
      (query) => meReadManyBillingAccountsQueryKey({ query }),
      (opts) => meReadManyBillingAccounts({ ...opts, throwOnError: true }),
      (opts) => meCreateBillingAccount({ ...opts, throwOnError: true }),
    ),
  organization: ({ organization }, ownership) => {
    if (!ownership?.ownedByMyMembership) {
      const path = { id: organization.id };
      return ownerQueries(
        { ownerModel: 'Organization', organizationId: organization.id },
        (query) => organizationReadManyBillingAccountsQueryKey({ path, query }),
        (opts) => organizationReadManyBillingAccounts({ ...opts, path, throwOnError: true }),
        (opts) => organizationCreateBillingAccount({ ...opts, path, throwOnError: true }),
      );
    }
    const { id, organizationId, userId } = myOrganizationUser(organization.id);
    const path = { id };
    return ownerQueries(
      { ownerModel: 'OrganizationUser', organizationId, userId },
      (query) => organizationUserReadManyBillingAccountsQueryKey({ path, query }),
      (opts) => organizationUserReadManyBillingAccounts({ ...opts, path, throwOnError: true }),
      (opts) => organizationUserCreateBillingAccount({ ...opts, path, throwOnError: true }),
    );
  },
  space: ({ organization, space }, ownership) => {
    if (!ownership?.ownedByMyMembership) {
      const path = { id: space.id };
      return ownerQueries(
        { ownerModel: 'Space', organizationId: organization.id, spaceId: space.id },
        (query) => spaceReadManyBillingAccountsQueryKey({ path, query }),
        (opts) => spaceReadManyBillingAccounts({ ...opts, path, throwOnError: true }),
        (opts) => spaceCreateBillingAccount({ ...opts, path, throwOnError: true }),
      );
    }
    const { id, organizationId, spaceId, userId } = mySpaceUser(space.id);
    const path = { id };
    return ownerQueries(
      { ownerModel: 'SpaceUser', organizationId, spaceId, userId },
      (query) => spaceUserReadManyBillingAccountsQueryKey({ path, query }),
      (opts) => spaceUserReadManyBillingAccounts({ ...opts, path, throwOnError: true }),
      (opts) => spaceUserCreateBillingAccount({ ...opts, path, throwOnError: true }),
    );
  },
});
