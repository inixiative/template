/**
 * @atlas
 * @kind query
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type { IntegrationOwnerModel } from '@template/db';
import {
  integrationDelete,
  type MeReadManyIntegrationsData,
  meCreateIntegration,
  meReadManyIntegrations,
  meReadManyIntegrationsQueryKey,
  organizationCreateIntegration,
  organizationReadManyIntegrations,
  organizationReadManyIntegrationsQueryKey,
  organizationUserCreateIntegration,
  organizationUserReadManyIntegrations,
  organizationUserReadManyIntegrationsQueryKey,
  spaceCreateIntegration,
  spaceReadManyIntegrations,
  spaceReadManyIntegrationsQueryKey,
  spaceUserCreateIntegration,
  spaceUserReadManyIntegrations,
  spaceUserReadManyIntegrationsQueryKey,
} from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { mutation } from '@template/ui/lib/makeContextQueries';

export type IntegrationListQuery = NonNullable<MeReadManyIntegrationsData['query']>;
export type IntegrationOwnerQueries = ReturnType<typeof ownerQueries>;
type ReadManyOptions = Parameters<typeof meReadManyIntegrations>[0];
type CreateOptions = Parameters<typeof meCreateIntegration>[0];

const deleteIntegration = mutation({
  mutationFn: apiMutation((opts: Parameters<typeof integrationDelete>[0]) =>
    integrationDelete(opts),
  ),
});

const ownerQueries = (
  ownerModel: IntegrationOwnerModel,
  readManyQueryKey: (query?: IntegrationListQuery) => QueryKey,
  readMany: (opts: ReadManyOptions) => ReturnType<typeof meReadManyIntegrations<true>>,
  create: (opts: CreateOptions) => ReturnType<typeof meCreateIntegration>,
) => ({
  owner: { ownerModel },
  readManyQueryKey,
  readMany: apiMutation(readMany),
  create: mutation({ mutationFn: apiMutation(create) }),
  delete: deleteIntegration,
});

export const integrationOwnerQueries = {
  User: () =>
    ownerQueries(
      'User',
      (query) => meReadManyIntegrationsQueryKey({ query }),
      (opts) => meReadManyIntegrations({ ...opts, throwOnError: true }),
      (opts) => meCreateIntegration(opts),
    ),
  Organization: (id: string) => {
    const path = { id };
    return ownerQueries(
      'Organization',
      (query) => organizationReadManyIntegrationsQueryKey({ path, query }),
      (opts) => organizationReadManyIntegrations({ ...opts, path, throwOnError: true }),
      (opts) => organizationCreateIntegration({ ...opts, path }),
    );
  },
  OrganizationUser: (id: string) => {
    const path = { id };
    return ownerQueries(
      'OrganizationUser',
      (query) => organizationUserReadManyIntegrationsQueryKey({ path, query }),
      (opts) => organizationUserReadManyIntegrations({ ...opts, path, throwOnError: true }),
      (opts) => organizationUserCreateIntegration({ ...opts, path }),
    );
  },
  Space: (id: string) => {
    const path = { id };
    return ownerQueries(
      'Space',
      (query) => spaceReadManyIntegrationsQueryKey({ path, query }),
      (opts) => spaceReadManyIntegrations({ ...opts, path, throwOnError: true }),
      (opts) => spaceCreateIntegration({ ...opts, path }),
    );
  },
  SpaceUser: (id: string) => {
    const path = { id };
    return ownerQueries(
      'SpaceUser',
      (query) => spaceUserReadManyIntegrationsQueryKey({ path, query }),
      (opts) => spaceUserReadManyIntegrations({ ...opts, path, throwOnError: true }),
      (opts) => spaceUserCreateIntegration({ ...opts, path }),
    );
  },
} satisfies Record<IntegrationOwnerModel, (id: string) => IntegrationOwnerQueries>;
