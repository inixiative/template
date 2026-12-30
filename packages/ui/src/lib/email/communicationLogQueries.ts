/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import {
  type AdminCommunicationLogReadManyResponses,
  type CommunicationLogReadLensData,
  type MeReadManyCommunicationLogsResponse,
  sdk,
} from '@template/sdk';
import { apiQueryOptions, type QuerySlot } from '@template/ui/lib/apiQueryOptions';
import {
  authenticatedContextToOwnerColumns,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { type NormalizedLensData, normalizeLens } from '@template/ui/lib/email/normalizeLens';
import { ownerOperationTarget } from '@template/ui/lib/ownerOperationTarget';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type ListedCommunicationLog = AdminCommunicationLogReadManyResponses[200]['data'][number];

export type CommunicationLogLensData = NormalizedLensData;

export type CommunicationLogQueries = {
  operationId: string;
  list: QuerySlot<MeReadManyCommunicationLogsResponse>;
  readLens: QuerySlot<CommunicationLogLensData>;
};

const communicationLogReadLensSlot = (
  query: CommunicationLogReadLensData['query'],
): QuerySlot<CommunicationLogLensData> => {
  const slot = apiQueryOptions(sdk.communicationLog.readLens, { query });
  return {
    queryKey: slot.queryKey,
    queryFn: async (ctx) => normalizeLens((await slot.queryFn(ctx)).data),
  };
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
  readLens: communicationLogReadLensSlot({ ownerModel: 'platform' }),
};

export const communicationLogQueries = (
  context: AuthenticatedContext,
  options?: { ownerModel?: OwnerModel },
): CommunicationLogQueries => {
  const { module, ownerModel, path } = ownerOperationTarget(context, options?.ownerModel);
  const boundPath = path ? { path } : undefined;
  const userId = useAppStore.getState().auth.user?.id ?? null;
  const ownerColumns = authenticatedContextToOwnerColumns(context, userId, ownerModel);
  return {
    operationId: OPERATION_ID_BY_MODULE[module],
    list: apiQueryOptions(sdk[module].communicationLog.readMany, boundPath),
    readLens: communicationLogReadLensSlot({
      ownerModel: ownerColumns.ownerModel,
      ...(ownerColumns.userId ? { userId: ownerColumns.userId } : {}),
      ...(ownerColumns.organizationId ? { organizationId: ownerColumns.organizationId } : {}),
      ...(ownerColumns.spaceId ? { spaceId: ownerColumns.spaceId } : {}),
    }),
  };
};
