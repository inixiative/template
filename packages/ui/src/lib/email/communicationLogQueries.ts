/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import {
  type AdminCommunicationLogReadManyResponses,
  adminCommunicationLogReadMany,
  adminCommunicationLogReadManyQueryKey,
  type CommunicationLogReadLensData,
  communicationLogReadLens,
  communicationLogReadLensQueryKey,
  type MeReadManyCommunicationLogsResponse,
  meReadManyCommunicationLogs,
  meReadManyCommunicationLogsQueryKey,
  organizationReadManyCommunicationLogs,
  organizationReadManyCommunicationLogsQueryKey,
  organizationUserReadManyCommunicationLogs,
  organizationUserReadManyCommunicationLogsQueryKey,
  spaceReadManyCommunicationLogs,
  spaceReadManyCommunicationLogsQueryKey,
  spaceUserReadManyCommunicationLogs,
  spaceUserReadManyCommunicationLogsQueryKey,
} from '@template/sdk';
import { apiQuery } from '@template/ui/lib/apiQuery';
import {
  contextTypeToOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { type NormalizedLensData, normalizeLens } from '@template/ui/lib/email/normalizeLens';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';
import { myOrganizationUser, mySpaceUser } from '@template/ui/lib/myMembership';

export type ListedCommunicationLog = AdminCommunicationLogReadManyResponses[200]['data'][number];

export type CommunicationLogLensData = NormalizedLensData;

export type CommunicationLogQueries = {
  operationId: string;
  list: QuerySlot<MeReadManyCommunicationLogsResponse>;
  readLens: QuerySlot<CommunicationLogLensData>;
};

const communicationLogReadLensSlot = (
  query: CommunicationLogReadLensData['query'],
): QuerySlot<CommunicationLogLensData> => ({
  queryKey: communicationLogReadLensQueryKey({ query }),
  queryFn: async (ctx) => normalizeLens((await apiQuery(communicationLogReadLens<true>)(ctx)).data),
});

const buildCommunicationLogQueries = (
  operationId: string,
  listQueryKey: QueryKey,
  listQueryFn: QuerySlot<MeReadManyCommunicationLogsResponse>['queryFn'],
  lensQuery: CommunicationLogReadLensData['query'],
): CommunicationLogQueries => ({
  operationId,
  list: { queryKey: listQueryKey, queryFn: listQueryFn },
  readLens: communicationLogReadLensSlot(lensQuery),
});

export const adminCommunicationLogQueries: CommunicationLogQueries = buildCommunicationLogQueries(
  'adminCommunicationLogReadMany',
  adminCommunicationLogReadManyQueryKey(),
  apiQuery(adminCommunicationLogReadMany<true>),
  { ownerModel: 'platform' },
);

export const communicationLogQueries = makeContextQueries<{
  ownerModel?: OwnerModel;
}>()<CommunicationLogQueries>({
  user: ({ user }, options) => {
    contextTypeToOwnerModel('user', options?.ownerModel);
    return buildCommunicationLogQueries(
      'meReadManyCommunicationLogs',
      meReadManyCommunicationLogsQueryKey(),
      apiQuery(meReadManyCommunicationLogs<true>),
      { ownerModel: 'User', userId: user.id },
    );
  },
  organization: ({ organization }, options) => {
    if (contextTypeToOwnerModel('organization', options?.ownerModel) === 'Organization') {
      return buildCommunicationLogQueries(
        'organizationReadManyCommunicationLogs',
        organizationReadManyCommunicationLogsQueryKey({ path: { id: organization.id } }),
        apiQuery(organizationReadManyCommunicationLogs<true>),
        { ownerModel: 'Organization', organizationId: organization.id },
      );
    }
    const member = myOrganizationUser(organization.id);
    return buildCommunicationLogQueries(
      'organizationUserReadManyCommunicationLogs',
      organizationUserReadManyCommunicationLogsQueryKey({ path: { id: member.id } }),
      apiQuery(organizationUserReadManyCommunicationLogs<true>),
      { ownerModel: 'OrganizationUser', organizationId: organization.id, userId: member.userId },
    );
  },
  space: ({ space }, options) => {
    if (contextTypeToOwnerModel('space', options?.ownerModel) === 'Space') {
      return buildCommunicationLogQueries(
        'spaceReadManyCommunicationLogs',
        spaceReadManyCommunicationLogsQueryKey({ path: { id: space.id } }),
        apiQuery(spaceReadManyCommunicationLogs<true>),
        { ownerModel: 'Space', organizationId: space.organizationId, spaceId: space.id },
      );
    }
    const member = mySpaceUser(space.id);
    return buildCommunicationLogQueries(
      'spaceUserReadManyCommunicationLogs',
      spaceUserReadManyCommunicationLogsQueryKey({ path: { id: member.id } }),
      apiQuery(spaceUserReadManyCommunicationLogs<true>),
      {
        ownerModel: 'SpaceUser',
        organizationId: space.organizationId,
        spaceId: space.id,
        userId: member.userId,
      },
    );
  },
});
