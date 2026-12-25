/**
 * @atlas
 * @kind query
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import {
  type MeReadManyBillingAccountsData,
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

const ownerQueries = (
  readManyQueryKey: (query?: BillingAccountListQuery) => QueryKey,
  readMany: (opts: ReadManyOptions) => ReturnType<typeof meReadManyBillingAccounts<true>>,
  create: (opts: CreateOptions) => ReturnType<typeof meCreateBillingAccount<true>>,
) => ({
  readManyQueryKey,
  readMany: apiMutation(readMany),
  create: apiMutation(create),
});

export const billingAccountContextQueries = makeContextQueries<MyMembershipOwnership>()({
  user: () =>
    ownerQueries(
      (query) => meReadManyBillingAccountsQueryKey({ query }),
      (opts) => meReadManyBillingAccounts({ ...opts, throwOnError: true }),
      (opts) => meCreateBillingAccount({ ...opts, throwOnError: true }),
    ),
  organization: ({ organization }, ownership) => {
    if (!ownership?.ownedByMyMembership) {
      const path = { id: organization.id };
      return ownerQueries(
        (query) => organizationReadManyBillingAccountsQueryKey({ path, query }),
        (opts) => organizationReadManyBillingAccounts({ ...opts, path, throwOnError: true }),
        (opts) => organizationCreateBillingAccount({ ...opts, path, throwOnError: true }),
      );
    }
    const path = { id: myOrganizationUser(organization.id).id };
    return ownerQueries(
      (query) => organizationUserReadManyBillingAccountsQueryKey({ path, query }),
      (opts) => organizationUserReadManyBillingAccounts({ ...opts, path, throwOnError: true }),
      (opts) => organizationUserCreateBillingAccount({ ...opts, path, throwOnError: true }),
    );
  },
  space: ({ space }, ownership) => {
    if (!ownership?.ownedByMyMembership) {
      const path = { id: space.id };
      return ownerQueries(
        (query) => spaceReadManyBillingAccountsQueryKey({ path, query }),
        (opts) => spaceReadManyBillingAccounts({ ...opts, path, throwOnError: true }),
        (opts) => spaceCreateBillingAccount({ ...opts, path, throwOnError: true }),
      );
    }
    const path = { id: mySpaceUser(space.id).id };
    return ownerQueries(
      (query) => spaceUserReadManyBillingAccountsQueryKey({ path, query }),
      (opts) => spaceUserReadManyBillingAccounts({ ...opts, path, throwOnError: true }),
      (opts) => spaceUserCreateBillingAccount({ ...opts, path, throwOnError: true }),
    );
  },
});
