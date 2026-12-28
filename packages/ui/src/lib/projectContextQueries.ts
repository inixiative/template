/**
 * @atlas
 * @kind query
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk
 */
import type { QueryKey } from '@tanstack/react-query';
import type { IntegrationOwnerModel, ProjectOwnerModel } from '@template/db';
import {
  type IntegrationCreateManyProjectIntegrationsData,
  integrationCreateManyProjectIntegrations,
  integrationReadManyIntegrationResources,
  integrationReadManyIntegrationResourcesQueryKey,
  integrationReadManyProjectIntegrations,
  type MeCreateProjectData,
  type MeReadManyIntegrationsResponses,
  type MeReadManyProjectsResponses,
  meCreateProject,
  meReadManyProjects,
  meReadManyProjectsQueryKey,
  organizationCreateProject,
  organizationReadManyProjects,
  organizationReadManyProjectsQueryKey,
  organizationUserCreateProject,
  organizationUserReadManyProjects,
  organizationUserReadManyProjectsQueryKey,
  type ProjectCreateProjectIntegrationData,
  type ProjectReadManyProjectIntegrationsResponses,
  type ProjectUpdateData,
  projectCreateProjectIntegration,
  projectDelete,
  projectIntegrationDelete,
  projectIntegrationResourceDelete,
  projectRead,
  projectReadManyProjectIntegrations,
  projectReadManyProjectIntegrationsQueryKey,
  projectReadQueryKey,
  projectUpdate,
  spaceCreateProject,
  spaceReadManyProjects,
  spaceReadManyProjectsQueryKey,
  spaceUserCreateProject,
  spaceUserReadManyProjects,
  spaceUserReadManyProjectsQueryKey,
} from '@template/sdk';
import { isAnyProviderOnePer } from '@template/shared/integrations/integrationOnePer';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import {
  contextTypeToOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';
import { integrationOwnerQueries } from '@template/ui/lib/integrationOwnerQueries';
import type { ClientInjectedOptions } from '@template/ui/lib/makeAuthenticatedApiFetch';
import { makeContextQueries, mutation, query } from '@template/ui/lib/makeContextQueries';
import { myOrganizationUser, mySpaceUser } from '@template/ui/lib/myMembership';
import { ownerIntegrationsQueryOptions } from '@template/ui/lib/ownerIntegrationsQueryOptions';
import type { AuthSlice } from '@template/ui/store/types/auth';

export type ProjectRecord = MeReadManyProjectsResponses[200]['data'][number];
export type ProjectIntegrationRecord =
  ProjectReadManyProjectIntegrationsResponses[200]['data'][number];
export type IntegrationSummaryRecord = MeReadManyIntegrationsResponses[200]['data'][number];

type ReadManyProjectsOptions = Parameters<typeof meReadManyProjects>[0];
type CreateProjectOptions = Parameters<typeof meCreateProject>[0];

type ProjectUpdateVariables = Pick<ProjectUpdateData, 'path' | 'body'>;
type ProjectCreateIntegrationVariables = Pick<ProjectCreateProjectIntegrationData, 'path' | 'body'>;

export const projectDeleteMutationFn = apiMutation((opts: Parameters<typeof projectDelete>[0]) =>
  projectDelete({ ...opts, throwOnError: true }),
);

const deleteProject = mutation({
  mutationFn: projectDeleteMutationFn,
});

const buildProjectOwnerQueries = (
  ownerModel: ProjectOwnerModel,
  queryKey: QueryKey,
  readMany: (opts: ReadManyProjectsOptions) => ReturnType<typeof meReadManyProjects<true>>,
  create: (opts: CreateProjectOptions) => ReturnType<typeof meCreateProject<true>>,
) => ({
  owner: { ownerModel },
  readMany: query({ queryKey, queryFn: apiQuery(readMany) }),
  create: mutation({ mutationFn: apiMutation(create) }),
  delete: deleteProject,
});

export type ProjectOwnerQueries = ReturnType<typeof buildProjectOwnerQueries>;

/** Tenant-context project queries for User (me), Organization, OrganizationUser, Space, and SpaceUser. */
export const projectContextQueries = makeContextQueries<{ ownerModel?: OwnerModel }>()({
  user: (_args, options) => {
    contextTypeToOwnerModel('user', options?.ownerModel);
    return buildProjectOwnerQueries(
      'User',
      meReadManyProjectsQueryKey(),
      (opts) => meReadManyProjects({ ...opts, throwOnError: true }),
      (opts) => meCreateProject({ ...opts, throwOnError: true }),
    );
  },
  organization: ({ organization }, options) => {
    if (contextTypeToOwnerModel('organization', options?.ownerModel) === 'Organization') {
      const path = { id: organization.id };
      return buildProjectOwnerQueries(
        'Organization',
        organizationReadManyProjectsQueryKey({ path }),
        (opts) => organizationReadManyProjects({ ...opts, path, throwOnError: true }),
        (opts) => organizationCreateProject({ ...opts, path, throwOnError: true }),
      );
    }
    const path = { id: myOrganizationUser(organization.id).id };
    return buildProjectOwnerQueries(
      'OrganizationUser',
      organizationUserReadManyProjectsQueryKey({ path }),
      (opts) => organizationUserReadManyProjects({ ...opts, path, throwOnError: true }),
      (opts) => organizationUserCreateProject({ ...opts, path, throwOnError: true }),
    );
  },
  space: ({ space }, options) => {
    if (contextTypeToOwnerModel('space', options?.ownerModel) === 'Space') {
      const path = { id: space.id };
      return buildProjectOwnerQueries(
        'Space',
        spaceReadManyProjectsQueryKey({ path }),
        (opts) => spaceReadManyProjects({ ...opts, path, throwOnError: true }),
        (opts) => spaceCreateProject({ ...opts, path, throwOnError: true }),
      );
    }
    const path = { id: mySpaceUser(space.id).id };
    return buildProjectOwnerQueries(
      'SpaceUser',
      spaceUserReadManyProjectsQueryKey({ path }),
      (opts) => spaceUserReadManyProjects({ ...opts, path, throwOnError: true }),
      (opts) => spaceUserCreateProject({ ...opts, path, throwOnError: true }),
    );
  },
});

const everyRow = { query: { pageSize: 1000 } };

export type ProjectCreateBody = MeCreateProjectData['body'];

export const projectReadQueryOptions = (projectId: string) => ({
  queryKey: projectReadQueryKey({ path: { id: projectId } }),
  queryFn: apiQuery((opts: Parameters<typeof projectRead>[0]) =>
    projectRead({ ...opts, path: { id: projectId }, throwOnError: true }),
  ),
});

export const projectUpdateMutationFn = apiMutation(
  (opts: ProjectUpdateVariables & ClientInjectedOptions) =>
    projectUpdate({ ...opts, throwOnError: true }),
);

export const projectReadManyProjectIntegrationsQueryOptions = (projectId: string) => ({
  queryKey: projectReadManyProjectIntegrationsQueryKey({
    path: { id: projectId },
    ...everyRow,
  }),
  queryFn: apiQuery((opts: Parameters<typeof projectReadManyProjectIntegrations>[0]) =>
    projectReadManyProjectIntegrations({
      ...opts,
      path: { id: projectId },
      ...everyRow,
      throwOnError: true,
    }),
  ),
});

export const projectCreateProjectIntegrationMutationFn = apiMutation(
  (opts: ProjectCreateIntegrationVariables & ClientInjectedOptions) =>
    projectCreateProjectIntegration({ ...opts, throwOnError: true }),
);

export const projectIntegrationDeleteMutationFn = apiMutation(
  (opts: Parameters<typeof projectIntegrationDelete>[0]) =>
    projectIntegrationDelete({ ...opts, throwOnError: true }),
);

export const integrationReadManyIntegrationResourcesQueryOptions = (integrationId: string) => ({
  queryKey: integrationReadManyIntegrationResourcesQueryKey({
    path: { id: integrationId },
    ...everyRow,
  }),
  queryFn: apiQuery((opts: Parameters<typeof integrationReadManyIntegrationResources>[0]) =>
    integrationReadManyIntegrationResources({
      ...opts,
      path: { id: integrationId },
      ...everyRow,
      throwOnError: true,
    }),
  ),
});

export const integrationReadManyProjectIntegrationsQueryOptions = (integrationId: string) =>
  apiBatchQuery(integrationReadManyProjectIntegrations<true>, {
    path: { id: integrationId },
    ...everyRow,
  });

export const integrationCreateManyProjectIntegrationsMutationFn = apiMutation(
  (
    opts: Pick<IntegrationCreateManyProjectIntegrationsData, 'path' | 'body'> &
      ClientInjectedOptions,
  ) => integrationCreateManyProjectIntegrations({ ...opts, throwOnError: true }),
);

export const projectIntegrationResourceDeleteMutationFn = apiMutation(
  (opts: Parameters<typeof projectIntegrationResourceDelete>[0]) =>
    projectIntegrationResourceDelete({ ...opts, throwOnError: true }),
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
      return [meReadManyProjectsQueryKey()];
    case 'Organization':
      return project.organizationId
        ? [organizationReadManyProjectsQueryKey({ path: { id: project.organizationId } })]
        : [];
    case 'OrganizationUser': {
      const member = project.organizationId
        ? auth.organizationUsers?.[project.organizationId]
        : undefined;
      return member ? [organizationUserReadManyProjectsQueryKey({ path: { id: member.id } })] : [];
    }
    case 'Space':
      return project.spaceId
        ? [spaceReadManyProjectsQueryKey({ path: { id: project.spaceId } })]
        : [];
    case 'SpaceUser': {
      const member = project.spaceId ? auth.spaceUsers?.[project.spaceId] : undefined;
      return member ? [spaceUserReadManyProjectsQueryKey({ path: { id: member.id } })] : [];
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
        query: ownerIntegrationsQueryOptions(integrationOwnerQueries.User()),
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
        query: ownerIntegrationsQueryOptions(integrationOwnerQueries.SpaceUser(spaceMember.id)),
      });
    }
  }

  if (project.spaceId) {
    scopes.push({
      key: `space:${project.spaceId}`,
      label: `${spaceName} integrations`,
      ownerModel: 'Space',
      query: ownerIntegrationsQueryOptions(integrationOwnerQueries.Space(project.spaceId)),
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
          integrationOwnerQueries.OrganizationUser(orgMember.id),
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
        integrationOwnerQueries.Organization(project.organizationId),
      ),
    });
  }

  return scopes;
};
