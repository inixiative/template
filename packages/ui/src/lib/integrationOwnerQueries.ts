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
import type { OwnerOperationTarget } from '@template/ui/lib/ownerOperationTarget';

export type IntegrationListQuery = NonNullable<MeReadManyIntegrationsData['query']>;

const deleteIntegration = {
  mutationFn: apiMutation(sdk.integration.delete),
};

export const integrationOwnerQueries = ({
  ownerModel,
  module,
  path,
}: OwnerOperationTarget<IntegrationOwnerModel>) => {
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

export type IntegrationOwnerQueries = ReturnType<typeof integrationOwnerQueries>;
