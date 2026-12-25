/**
 * @atlas
 * @kind utility
 * @partOf feature:integrations, feature:project, primitive:ui
 * @uses primitive:sdk
 */
import type { IntegrationCreateManyProjectIntegrationsData } from '@template/sdk';
import type { ProjectResourceSpec } from '@template/shared/integrations/projectResourceSpecs';
import { mapGroups } from '@template/shared/utils/mapGroups';
import type { ProjectRecord } from '@template/ui/lib/projectContextQueries';
import { compact, groupBy, isPlainObject } from 'es-toolkit';

export const CREATE_NEW_PROJECT = '__new__';
export const SKIP_RESOURCE = '__skip__';

export type ResourceProjectAssignment = {
  projectSelection: string;
  isIdentity: boolean;
};

export type ExistingResourceAssignment = {
  id: string;
  integrationResourceId: string;
  projectId: string;
  projectName: string;
  isIdentity: boolean;
};

export type MappedIntegrationResource = {
  id: string;
  kind: string;
  name: string;
  metadata?: unknown;
};

export type LoadedProjectIntegration = {
  projectId: string;
  project: { name: string };
  projectIntegrationResources: readonly {
    id: string;
    integrationResourceId: string;
    isIdentity: boolean;
  }[];
};

export type IntegrationProjectsSavePlan = {
  projectIntegrationResourceIdsToDelete: string[];
  payload: IntegrationCreateManyProjectIntegrationsData['body'];
};

export const defaultProjectNameFor = (
  resource: Pick<MappedIntegrationResource, 'name' | 'metadata'>,
  spec: ProjectResourceSpec,
): string =>
  spec.defaultProjectName({
    name: resource.name,
    metadata: isPlainObject(resource.metadata)
      ? (resource.metadata as Record<string, unknown>)
      : null,
  });

export const indexExistingAssignments = (
  projectIntegrations: readonly LoadedProjectIntegration[],
): Record<string, ExistingResourceAssignment[]> => {
  const flattened: ExistingResourceAssignment[] = projectIntegrations.flatMap(
    (projectIntegration) =>
      projectIntegration.projectIntegrationResources.map((projectIntegrationResource) => ({
        id: projectIntegrationResource.id,
        integrationResourceId: projectIntegrationResource.integrationResourceId,
        projectId: projectIntegration.projectId,
        projectName: projectIntegration.project.name,
        isIdentity: projectIntegrationResource.isIdentity,
      })),
  );
  return groupBy(flattened, (item) => item.integrationResourceId);
};

export const defaultAssignmentFor = (
  integrationResourceId: string,
  existingByResourceId: Readonly<Record<string, readonly ExistingResourceAssignment[]>>,
  projectIntegrationsTruncated: boolean,
): ResourceProjectAssignment => {
  const primaryAssignment = existingByResourceId[integrationResourceId]?.[0];
  if (primaryAssignment) {
    return {
      projectSelection: primaryAssignment.projectId,
      isIdentity: primaryAssignment.isIdentity,
    };
  }
  if (projectIntegrationsTruncated) {
    return { projectSelection: SKIP_RESOURCE, isIdentity: false };
  }
  return { projectSelection: CREATE_NEW_PROJECT, isIdentity: true };
};

export const resolveResourceAssignment = (
  assignments: Readonly<Record<string, ResourceProjectAssignment>>,
  integrationResourceId: string,
  existingByResourceId: Readonly<Record<string, readonly ExistingResourceAssignment[]>>,
  projectIntegrationsTruncated: boolean,
): ResourceProjectAssignment =>
  assignments[integrationResourceId] ??
  defaultAssignmentFor(integrationResourceId, existingByResourceId, projectIntegrationsTruncated);

export const applyResourceAssignment = (params: {
  assignments: Readonly<Record<string, ResourceProjectAssignment>>;
  integrationResourceId: string;
  next: ResourceProjectAssignment;
  mappedResources: readonly MappedIntegrationResource[];
  existingByResourceId: Readonly<Record<string, readonly ExistingResourceAssignment[]>>;
  projectIntegrationsTruncated: boolean;
}): Record<string, ResourceProjectAssignment> => {
  const {
    assignments,
    integrationResourceId,
    next,
    mappedResources,
    existingByResourceId,
    projectIntegrationsTruncated,
  } = params;
  const updated: Record<string, ResourceProjectAssignment> = {
    ...assignments,
    [integrationResourceId]: next,
  };
  if (
    next.isIdentity &&
    next.projectSelection !== CREATE_NEW_PROJECT &&
    next.projectSelection !== SKIP_RESOURCE
  ) {
    for (const other of mappedResources) {
      if (other.id === integrationResourceId) continue;
      const otherAssignment = resolveResourceAssignment(
        assignments,
        other.id,
        existingByResourceId,
        projectIntegrationsTruncated,
      );
      if (
        otherAssignment.projectSelection === next.projectSelection &&
        otherAssignment.isIdentity
      ) {
        updated[other.id] = { ...otherAssignment, isIdentity: false };
      }
    }
  }
  return updated;
};

const hasOtherIdentityForProject = (params: {
  integrationResourceId: string;
  projectId: string;
  assignments: Readonly<Record<string, ResourceProjectAssignment>>;
  mappedResources: readonly MappedIntegrationResource[];
  mappedResourceIds: ReadonlySet<string>;
  existingByResourceId: Readonly<Record<string, readonly ExistingResourceAssignment[]>>;
  loadedProjectIntegrations: readonly LoadedProjectIntegration[];
  projectIntegrationsTruncated: boolean;
}): boolean => {
  const {
    integrationResourceId,
    projectId,
    assignments,
    mappedResources,
    mappedResourceIds,
    existingByResourceId,
    loadedProjectIntegrations,
    projectIntegrationsTruncated,
  } = params;
  const inMappedResources = mappedResources.some((other) => {
    if (other.id === integrationResourceId) return false;
    const otherAssignment = resolveResourceAssignment(
      assignments,
      other.id,
      existingByResourceId,
      projectIntegrationsTruncated,
    );
    return otherAssignment.projectSelection === projectId && otherAssignment.isIdentity;
  });
  if (inMappedResources) return true;

  const loadedProjectIntegration = loadedProjectIntegrations.find(
    (projectIntegration) => projectIntegration.projectId === projectId,
  );
  return (loadedProjectIntegration?.projectIntegrationResources ?? []).some(
    (resourceLink) =>
      resourceLink.isIdentity &&
      resourceLink.integrationResourceId !== integrationResourceId &&
      !mappedResourceIds.has(resourceLink.integrationResourceId),
  );
};

export const resolveNextIsIdentity = (params: {
  integrationResourceId: string;
  projectSelection: string;
  assignments: Readonly<Record<string, ResourceProjectAssignment>>;
  mappedResources: readonly MappedIntegrationResource[];
  mappedResourceIds: ReadonlySet<string>;
  existingByResourceId: Readonly<Record<string, readonly ExistingResourceAssignment[]>>;
  loadedProjectIntegrations: readonly LoadedProjectIntegration[];
  projectIntegrationsTruncated: boolean;
}): boolean => {
  if (params.projectSelection === CREATE_NEW_PROJECT) return true;
  if (params.projectSelection === SKIP_RESOURCE) return false;
  return !hasOtherIdentityForProject({
    ...params,
    projectId: params.projectSelection,
  });
};

export const buildProjectSelectOptions = (params: {
  defaultName: string;
  compatibleProjects: readonly ProjectRecord[];
  existingAssignments: readonly ExistingResourceAssignment[];
}) => {
  const compatibleProjectIds = new Set(params.compatibleProjects.map((project) => project.id));
  return [
    { value: CREATE_NEW_PROJECT, label: `New project: ${params.defaultName}` },
    ...params.compatibleProjects.map((project) => ({
      value: project.id,
      label: project.name,
    })),
    ...params.existingAssignments
      .filter((assignment) => !compatibleProjectIds.has(assignment.projectId))
      .map((assignment) => ({
        value: assignment.projectId,
        label: assignment.projectName,
      })),
    { value: SKIP_RESOURCE, label: 'Skip' },
  ];
};

type NewProjectDraft = {
  defaultName: string;
  fallbackName: string;
  integrationResourceId: string;
  isIdentity: boolean;
};

type ExistingProjectResourceUpdate = {
  projectId: string;
  integrationResourceId: string;
  isIdentity: boolean;
};

type ClassifiedResourceChange = {
  unlinkId?: string;
  newProjectDraft?: NewProjectDraft;
  existingUpdate?: ExistingProjectResourceUpdate;
};

const classifyResourceChange = (
  resource: MappedIntegrationResource,
  params: {
    specsByKind: Readonly<Record<string, ProjectResourceSpec>>;
    assignments: Readonly<Record<string, ResourceProjectAssignment>>;
    existingByResourceId: Readonly<Record<string, readonly ExistingResourceAssignment[]>>;
    projectIntegrationsTruncated: boolean;
  },
): ClassifiedResourceChange | null => {
  const { specsByKind, assignments, existingByResourceId, projectIntegrationsTruncated } = params;
  const primaryAssignment = existingByResourceId[resource.id]?.[0];
  const current = defaultAssignmentFor(
    resource.id,
    existingByResourceId,
    projectIntegrationsTruncated,
  );
  const selected = resolveResourceAssignment(
    assignments,
    resource.id,
    existingByResourceId,
    projectIntegrationsTruncated,
  );
  const changed =
    (!primaryAssignment && selected.projectSelection !== SKIP_RESOURCE) ||
    selected.projectSelection !== current.projectSelection ||
    selected.isIdentity !== current.isIdentity;
  if (!changed) return null;

  // Only unlink the row's own displayed assignment so links from other projects remain intact.
  const unlinkId =
    primaryAssignment && primaryAssignment.projectId !== selected.projectSelection
      ? primaryAssignment.id
      : undefined;

  if (selected.projectSelection === SKIP_RESOURCE) return { unlinkId };

  if (selected.projectSelection === CREATE_NEW_PROJECT) {
    const spec = specsByKind[resource.kind];
    if (!spec) return { unlinkId };
    return {
      unlinkId,
      newProjectDraft: {
        defaultName: defaultProjectNameFor(resource, spec),
        fallbackName: resource.name,
        integrationResourceId: resource.id,
        isIdentity: selected.isIdentity,
      },
    };
  }

  return {
    unlinkId,
    existingUpdate: {
      projectId: selected.projectSelection,
      integrationResourceId: resource.id,
      isIdentity: selected.isIdentity,
    },
  };
};

const buildNewProjectEntries = (
  drafts: readonly NewProjectDraft[],
): IntegrationCreateManyProjectIntegrationsData['body'] => {
  const defaultNameCounts = groupBy(drafts, (item) => item.defaultName);
  return drafts.map((draft) => ({
    project: {
      name:
        (defaultNameCounts[draft.defaultName]?.length ?? 0) > 1
          ? draft.fallbackName
          : draft.defaultName,
    },
    projectIntegrationResources: [
      {
        integrationResourceId: draft.integrationResourceId,
        isIdentity: draft.isIdentity,
      },
    ],
  }));
};

const buildExistingProjectEntries = (
  updates: readonly ExistingProjectResourceUpdate[],
): IntegrationCreateManyProjectIntegrationsData['body'] =>
  mapGroups(
    updates,
    (item) => item.projectId,
    (projectIntegrationResources, projectId) => ({
      projectId,
      projectIntegrationResources: projectIntegrationResources.map(
        ({ integrationResourceId, isIdentity }) => ({
          integrationResourceId,
          isIdentity,
        }),
      ),
    }),
  );

export const buildIntegrationProjectsSavePlan = (params: {
  mappedResources: readonly MappedIntegrationResource[];
  specsByKind: Readonly<Record<string, ProjectResourceSpec>>;
  assignments: Readonly<Record<string, ResourceProjectAssignment>>;
  existingByResourceId: Readonly<Record<string, readonly ExistingResourceAssignment[]>>;
  projectIntegrationsTruncated: boolean;
}): IntegrationProjectsSavePlan => {
  const changes = compact(
    params.mappedResources.map((resource) => classifyResourceChange(resource, params)),
  );
  const projectIntegrationResourceIdsToDelete = compact(changes.map((change) => change.unlinkId));
  const newProjectEntries = buildNewProjectEntries(
    compact(changes.map((change) => change.newProjectDraft)),
  );
  const existingProjectEntries = buildExistingProjectEntries(
    compact(changes.map((change) => change.existingUpdate)),
  );

  return {
    projectIntegrationResourceIdsToDelete,
    payload: [...newProjectEntries, ...existingProjectEntries],
  };
};
