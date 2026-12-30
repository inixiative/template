/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import {
  type AdminCommunicationLogReadManyResponses,
  type MeReadFilterSourcesCommunicationLogResponse,
  type MeReadManyCommunicationLogsResponse,
  sdk,
} from '@template/sdk';
import { apiQueryOptions, type QuerySlot } from '@template/ui/lib/apiQueryOptions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type ListedCommunicationLog = AdminCommunicationLogReadManyResponses[200]['data'][number];

export type CommunicationLogQueries = {
  operationId: string;
  list: QuerySlot<MeReadManyCommunicationLogsResponse>;
  filterSources: QuerySlot<MeReadFilterSourcesCommunicationLogResponse>;
};

const OPERATION_ID_BY_MODULE = {
  me: 'meReadManyCommunicationLogs',
  organization: 'organizationReadManyCommunicationLogs',
  organizationUser: 'organizationUserReadManyCommunicationLogs',
  space: 'spaceReadManyCommunicationLogs',
  spaceUser: 'spaceUserReadManyCommunicationLogs',
} as const;

export const adminCommunicationLogQueries: CommunicationLogQueries = {
  operationId: 'adminCommunicationLogReadMany',
  list: apiQueryOptions(sdk.admin.communicationLog.readMany),
  filterSources: apiQueryOptions(sdk.admin.communicationLog.readFilterSources),
};

export const communicationLogQueries = (
  context: AuthenticatedContext,
  options?: { ownerModel?: OwnerModel },
): CommunicationLogQueries => {
  const { module, path } = ownerOperationTarget(context, options?.ownerModel);
  const boundPath = path ? { path } : undefined;
  return {
    operationId: OPERATION_ID_BY_MODULE[module],
    list: apiQueryOptions(sdk[module].communicationLog.readMany, boundPath),
    filterSources: apiQueryOptions(sdk[module].communicationLog.readFilterSources, boundPath),
  };
};
