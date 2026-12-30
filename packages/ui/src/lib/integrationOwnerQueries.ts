/**
 * @atlas
 * @kind query
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type { IntegrationOwnerModel } from '@template/db';
import { type MeReadManyIntegrationsData, sdk } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import type { OwnerModule } from '@template/ui/lib/ownerOperationTarget';

export type IntegrationListQuery = NonNullable<MeReadManyIntegrationsData['query']>;

const deleteIntegration = {
  mutationFn: apiMutation(sdk.integration.delete),
};

export const buildIntegrationOwnerQueries = (
  ownerModel: IntegrationOwnerModel,
  module: OwnerModule,
  path?: { id: string },
) => {
  const boundPath = path ? { path } : undefined;
  return {
    owner: { ownerModel },
    readManyQueryKey: (query?: IntegrationListQuery): QueryKey =>
      apiQueryOptions(sdk[module].integration.readMany, { ...boundPath, query }).queryKey,
    readMany: apiMutation(sdk[module].integration.readMany, boundPath),
    create: { mutationFn: apiMutation(sdk[module].integration.create, boundPath) },
    delete: deleteIntegration,
  };
};

export type IntegrationOwnerQueries = ReturnType<typeof buildIntegrationOwnerQueries>;

export const integrationOwnerQueries = {
  User: () => buildIntegrationOwnerQueries('User', 'me'),
  Organization: (id: string) =>
    buildIntegrationOwnerQueries('Organization', 'organization', { id }),
  OrganizationUser: (id: string) =>
    buildIntegrationOwnerQueries('OrganizationUser', 'organizationUser', { id }),
  Space: (id: string) => buildIntegrationOwnerQueries('Space', 'space', { id }),
  SpaceUser: (id: string) => buildIntegrationOwnerQueries('SpaceUser', 'spaceUser', { id }),
} satisfies Record<IntegrationOwnerModel, (id: string) => IntegrationOwnerQueries>;
