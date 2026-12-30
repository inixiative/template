/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { SourceValues } from '@inixiative/json-rules';
import type { Decoration, RuleBuilderSource } from '@inixiative/rules-builder';
import {
  type AdminCommunicationLogReadManyResponses,
  adminCommunicationLogReadLens,
  adminCommunicationLogReadLensQueryKey,
  adminCommunicationLogReadMany,
  adminCommunicationLogReadManyQueryKey,
  type MeReadManyCommunicationLogsResponse,
  meReadLensCommunicationLog,
  meReadLensCommunicationLogQueryKey,
  meReadManyCommunicationLogs,
  meReadManyCommunicationLogsQueryKey,
  organizationReadLensCommunicationLog,
  organizationReadLensCommunicationLogQueryKey,
  organizationReadManyCommunicationLogs,
  organizationReadManyCommunicationLogsQueryKey,
  organizationUserReadLensCommunicationLog,
  organizationUserReadLensCommunicationLogQueryKey,
  organizationUserReadManyCommunicationLogs,
  organizationUserReadManyCommunicationLogsQueryKey,
  spaceReadLensCommunicationLog,
  spaceReadLensCommunicationLogQueryKey,
  spaceReadManyCommunicationLogs,
  spaceReadManyCommunicationLogsQueryKey,
  spaceUserReadLensCommunicationLog,
  spaceUserReadLensCommunicationLogQueryKey,
  spaceUserReadManyCommunicationLogs,
  spaceUserReadManyCommunicationLogsQueryKey,
} from '@template/sdk';
import { apiQuery } from '@template/ui/lib/apiQuery';
import {
  contextTypeToOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { makeContextQueries, type QuerySlot } from '@template/ui/lib/makeContextQueries';
import { myOrganizationUser, mySpaceUser } from '@template/ui/lib/myMembership';

export type ListedCommunicationLog = AdminCommunicationLogReadManyResponses[200]['data'][number];

export type CommunicationLogLensData = {
  source: RuleBuilderSource;
  sourceValues: SourceValues[];
  decoration: Decoration;
};

export type CommunicationLogQueries = {
  operationId: string;
  list: QuerySlot<MeReadManyCommunicationLogsResponse>;
  readLens: QuerySlot<CommunicationLogLensData>;
};

const normalizeLens = (raw: {
  source: unknown;
  sourceValues: unknown;
  decoration: unknown;
}): CommunicationLogLensData => ({
  source: raw.source as RuleBuilderSource,
  sourceValues: raw.sourceValues as SourceValues[],
  decoration: raw.decoration as Decoration,
});

export const adminCommunicationLogQueries: CommunicationLogQueries = {
  operationId: 'adminCommunicationLogReadMany',
  list: {
    queryKey: adminCommunicationLogReadManyQueryKey(),
    queryFn: apiQuery(adminCommunicationLogReadMany<true>),
  },
  readLens: {
    queryKey: adminCommunicationLogReadLensQueryKey(),
    queryFn: async (ctx) =>
      normalizeLens((await apiQuery(adminCommunicationLogReadLens<true>)(ctx)).data),
  },
};

export const communicationLogQueries = makeContextQueries<{
  ownerModel?: OwnerModel;
}>()<CommunicationLogQueries>({
  user: (_args, options) => {
    contextTypeToOwnerModel('user', options?.ownerModel);
    return {
      operationId: 'meReadManyCommunicationLogs',
      list: {
        queryKey: meReadManyCommunicationLogsQueryKey(),
        queryFn: apiQuery(meReadManyCommunicationLogs<true>),
      },
      readLens: {
        queryKey: meReadLensCommunicationLogQueryKey(),
        queryFn: async (ctx) =>
          normalizeLens((await apiQuery(meReadLensCommunicationLog<true>)(ctx)).data),
      },
    };
  },
  organization: ({ organization }, options) => {
    if (contextTypeToOwnerModel('organization', options?.ownerModel) === 'Organization') {
      const path = { id: organization.id };
      return {
        operationId: 'organizationReadManyCommunicationLogs',
        list: {
          queryKey: organizationReadManyCommunicationLogsQueryKey({ path }),
          queryFn: apiQuery(organizationReadManyCommunicationLogs<true>),
        },
        readLens: {
          queryKey: organizationReadLensCommunicationLogQueryKey({ path }),
          queryFn: async (ctx) =>
            normalizeLens((await apiQuery(organizationReadLensCommunicationLog<true>)(ctx)).data),
        },
      };
    }
    const path = { id: myOrganizationUser(organization.id).id };
    return {
      operationId: 'organizationUserReadManyCommunicationLogs',
      list: {
        queryKey: organizationUserReadManyCommunicationLogsQueryKey({ path }),
        queryFn: apiQuery(organizationUserReadManyCommunicationLogs<true>),
      },
      readLens: {
        queryKey: organizationUserReadLensCommunicationLogQueryKey({ path }),
        queryFn: async (ctx) =>
          normalizeLens((await apiQuery(organizationUserReadLensCommunicationLog<true>)(ctx)).data),
      },
    };
  },
  space: ({ space }, options) => {
    if (contextTypeToOwnerModel('space', options?.ownerModel) === 'Space') {
      const path = { id: space.id };
      return {
        operationId: 'spaceReadManyCommunicationLogs',
        list: {
          queryKey: spaceReadManyCommunicationLogsQueryKey({ path }),
          queryFn: apiQuery(spaceReadManyCommunicationLogs<true>),
        },
        readLens: {
          queryKey: spaceReadLensCommunicationLogQueryKey({ path }),
          queryFn: async (ctx) =>
            normalizeLens((await apiQuery(spaceReadLensCommunicationLog<true>)(ctx)).data),
        },
      };
    }
    const path = { id: mySpaceUser(space.id).id };
    return {
      operationId: 'spaceUserReadManyCommunicationLogs',
      list: {
        queryKey: spaceUserReadManyCommunicationLogsQueryKey({ path }),
        queryFn: apiQuery(spaceUserReadManyCommunicationLogs<true>),
      },
      readLens: {
        queryKey: spaceUserReadLensCommunicationLogQueryKey({ path }),
        queryFn: async (ctx) =>
          normalizeLens((await apiQuery(spaceUserReadLensCommunicationLog<true>)(ctx)).data),
      },
    };
  },
});
