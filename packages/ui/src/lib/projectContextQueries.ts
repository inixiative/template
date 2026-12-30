/**
 * @atlas
 * @kind query
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type { IntegrationOwnerModel } from '@template/db';
import {
  type MeCreateProjectData,
  type MeReadManyIntegrationsResponses,
  type MeReadManyProjectsResponses,
  type ProjectReadManyProjectIntegrationsResponses,
  sdk,
} from '@template/sdk';
import { isAnyProviderOnePer } from '@template/shared/integrations/integrationOnePer';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';
import { integrationOwnerQueries } from '@template/ui/lib/integrationOwnerQueries';
import { ownerIntegrationsQueryOptions } from '@template/ui/lib/ownerIntegrationsQueryOptions';
import {
  ownerOperationTarget,
  ownerOperationTargetFor,
} from '@template/ui/lib/ownerOperationTarget';
import type { AuthSlice } from '@template/ui/store/types/auth';
import type { TenantContext } from '@template/ui/store/types/tenant';

export type ProjectRecord = MeReadManyProjectsResponses[200]['data'][number];
export type ProjectIntegrationRecord =
  ProjectReadManyProjectIntegrationsResponses[200]['data'][number];
export type IntegrationSummaryRecord = MeReadManyIntegrationsResponses[200]['data'][number];

export const projectDeleteMutationFn = apiMutation(sdk.project.delete);

const deleteProject = {
  mutationFn: projectDeleteMutationFn,
};

/** Tenant-context project queries for User (me), Organization, OrganizationUser, Space, and SpaceUser. */
export const projectContextQueries = (
  context: TenantContext,
  options?: { ownerModel?: OwnerModel },
) => {
  const { module, ownerModel, path } = ownerOperationTarget(context, options?.ownerModel);
  const boundPath = path ? { path } : undefined;
  return {
    owner: { ownerModel },
    readMany: apiQueryOptions(sdk[module].project.readMany, boundPath),
    create: { mutationFn: apiMutation(sdk[module].project.create, boundPath) },
    delete: deleteProject,
  };
};

export type ProjectOwnerQueries = ReturnType<typeof projectContextQueries>;

const everyRow = { query: { pageSize: 1000 } };

export type ProjectCreateBody = MeCreateProjectData['body'];

export const projectReadQueryOptions = (projectId: string) =>
  apiQueryOptions(sdk.project.read, { path: { id: projectId } });

export const projectUpdateMutationFn = apiMutation(sdk.project.update);

export const projectReadManyProjectIntegrationsQueryOptions = (projectId: string) =>
  apiQueryOptions(sdk.project.projectIntegration.readMany, {
    path: { id: projectId },
    ...everyRow,
  });

export const projectCreateProjectIntegrationMutationFn = apiMutation(
  sdk.project.projectIntegration.create,
);

export const projectIntegrationDeleteMutationFn = apiMutation(sdk.projectIntegration.delete);

export const integrationReadManyIntegrationResourcesQueryOptions = (integrationId: string) =>
  apiQueryOptions(sdk.integration.integrationResource.readMany, {
    path: { id: integrationId },
    ...everyRow,
  });

export const integrationReadManyProjectIntegrationsQueryOptions = (integrationId: string) =>
  apiBatchQuery(sdk.integration.projectIntegration.readMany, {
    path: { id: integrationId },
    ...everyRow,
  });

export const integrationCreateManyProjectIntegrationsMutationFn = apiMutation(
  sdk.integration.projectIntegration.createMany,
);

export const projectIntegrationResourceDeleteMutationFn = apiMutation(
  sdk.projectIntegrationResource.delete,
);

type IntegrationScopeAuth = Pick<
  AuthSlice['auth'],
  'user' | 'organizations' | 'organizationUsers' | 'spaces' | 'spaceUsers'
>;

/**
 * Returns the owner's project-list query key prefix(es) for cache invalidation
 * after updating or deleting a project.
 */
export const projectToListQueryKeys = (
  project: ProjectRecord,
  auth: Pick<IntegrationScopeAuth, 'organizationUsers' | 'spaceUsers'>,
): QueryKey[] => {
  switch (project.ownerModel) {
    case 'User':
      return [sdk.me.project.readMany.queryKey()];
    case 'Organization':
      return project.organizationId
        ? [sdk.organization.project.readMany.queryKey({ path: { id: project.organizationId } })]
        : [];
    case 'OrganizationUser': {
      const member = project.organizationId
        ? auth.organizationUsers?.[project.organizationId]
        : undefined;
      return member
        ? [sdk.organizationUser.project.readMany.queryKey({ path: { id: member.id } })]
        : [];
    }
    case 'Space':
      return project.spaceId
        ? [sdk.space.project.readMany.queryKey({ path: { id: project.spaceId } })]
        : [];
    case 'SpaceUser': {
      const member = project.spaceId ? auth.spaceUsers?.[project.spaceId] : undefined;
      return member ? [sdk.spaceUser.project.readMany.queryKey({ path: { id: member.id } })] : [];
    }
  }
};

type ConnectableIntegrationScope = {
  key: string;
  label: string;
  ownerModel: IntegrationOwnerModel;
  query: ReturnType<typeof ownerIntegrationsQueryOptions>;
};

/**
 * Returns the owners whose Integrations to look through for one to connect to `project`, nearest
 * first. `isProjectCompatibleWithIntegration` says which of those Integrations may connect.
 * - User -> [Personal*]
 * - Organization, OrganizationUser -> [Your integrations in {org}*, Organization]
 * - Space, SpaceUser -> [Your integrations in {space}*, Space, Your integrations in {org}*, Organization]
 *
 * *Only on your own project, or on one no person owns when some provider is `projectPerUser`.
 */
export const projectToConnectableIntegrationScopes = (
  project: ProjectRecord,
  auth: IntegrationScopeAuth,
): ConnectableIntegrationScope[] => {
  const scopes: ConnectableIntegrationScope[] = [];
  const offersYourOwn = project.userId
    ? project.userId === auth.user?.id
    : isAnyProviderOnePer('projectPerUser');
  const orgName = project.organizationId
    ? (auth.organizations?.[project.organizationId]?.name ?? 'Organization')
    : 'Organization';
  const spaceName = project.spaceId ? (auth.spaces?.[project.spaceId]?.name ?? 'Space') : 'Space';

  if (project.ownerModel === 'User') {
    if (offersYourOwn) {
      scopes.push({
        key: 'user',
        label: 'Personal integrations',
        ownerModel: 'User',
        query: ownerIntegrationsQueryOptions(
          integrationOwnerQueries(ownerOperationTargetFor('User')),
        ),
      });
    }
    return scopes;
  }

  if (project.spaceId && offersYourOwn) {
    const spaceMember = auth.spaceUsers?.[project.spaceId];
    if (spaceMember) {
      scopes.push({
        key: `spaceUser:${spaceMember.id}`,
        label: `Your integrations in ${spaceName}`,
        ownerModel: 'SpaceUser',
        query: ownerIntegrationsQueryOptions(
          integrationOwnerQueries(ownerOperationTargetFor('SpaceUser', spaceMember.id)),
        ),
      });
    }
  }

  if (project.spaceId) {
    scopes.push({
      key: `space:${project.spaceId}`,
      label: `${spaceName} integrations`,
      ownerModel: 'Space',
      query: ownerIntegrationsQueryOptions(
        integrationOwnerQueries(ownerOperationTargetFor('Space', project.spaceId)),
      ),
    });
  }

  if (project.organizationId && offersYourOwn) {
    const orgMember = auth.organizationUsers?.[project.organizationId];
    if (orgMember) {
      scopes.push({
        key: `organizationUser:${orgMember.id}`,
        label: `Your integrations in ${orgName}`,
        ownerModel: 'OrganizationUser',
        query: ownerIntegrationsQueryOptions(
          integrationOwnerQueries(ownerOperationTargetFor('OrganizationUser', orgMember.id)),
        ),
      });
    }
  }

  if (project.organizationId) {
    scopes.push({
      key: `organization:${project.organizationId}`,
      label: `${orgName} integrations`,
      ownerModel: 'Organization',
      query: ownerIntegrationsQueryOptions(
        integrationOwnerQueries(ownerOperationTargetFor('Organization', project.organizationId)),
      ),
    });
  }

  return scopes;
};
