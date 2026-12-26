/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:integrations, feature:project, primitive:ui
 * @uses primitive:sdk
 */

import type {
  IntegrationReadManyIntegrationResourcesResponse,
  IntegrationReadManyProjectIntegrationsResponse,
} from '@template/sdk';
import { isProjectCompatibleWithIntegration } from '@template/shared/integrations/projectIntegrationOwner';
import type { ProjectResourceSpec } from '@template/shared/integrations/projectResourceSpecs';
import { Button, CardContentSkeleton, Select } from '@template/ui/components/primitives';
import { Checkbox } from '@template/ui/components/primitives/Checkbox';
import type { IntegrationProjectsSetupIntegration } from '@template/ui/components/projects/IntegrationProjectsSetup';
import {
  applyResourceAssignment,
  buildIntegrationProjectsSavePlan,
  buildProjectSelectOptions,
  defaultProjectNameFor,
  type IntegrationProjectsSavePlan,
  indexExistingAssignments,
  type ResourceProjectAssignment,
  resolveNextIsIdentity,
  resolveResourceAssignment,
  SKIP_RESOURCE,
} from '@template/ui/components/projects/integrationProjectsAssignments';
import type { ProjectRecord } from '@template/ui/lib/projectContextQueries';

type ResourceAssignmentsProps = {
  integration: IntegrationProjectsSetupIntegration;
  projects: readonly ProjectRecord[];
  specsByKind: Readonly<Record<string, ProjectResourceSpec>>;
  resources?: IntegrationReadManyIntegrationResourcesResponse;
  projectIntegrations?: IntegrationReadManyProjectIntegrationsResponse;
  assignments: Record<string, ResourceProjectAssignment>;
  onAssignmentsChange: (assignments: Record<string, ResourceProjectAssignment>) => void;
  isPending: boolean;
  onSave: (plan: IntegrationProjectsSavePlan) => void;
};

const isTruncated = ({ pagination }: { pagination?: { totalPages: number } }) =>
  (pagination?.totalPages ?? 1) > 1;

export const ResourceAssignments = ({
  integration,
  projects,
  specsByKind,
  resources,
  projectIntegrations,
  assignments,
  onAssignmentsChange,
  isPending,
  onSave,
}: ResourceAssignmentsProps) => {
  if (!resources || !projectIntegrations) return <CardContentSkeleton />;

  const projectIntegrationsTruncated = isTruncated(projectIntegrations);
  const loadedProjectIntegrations = projectIntegrations.data;
  const existingByResourceId = indexExistingAssignments(loadedProjectIntegrations);
  const mappedResources = resources.data.filter(
    (resource) => resource.status === 'tracked' && Boolean(specsByKind[resource.kind]),
  );
  const mappedResourceIds = new Set(mappedResources.map((resource) => resource.id));
  const compatibleProjects = projects.filter((project) =>
    isProjectCompatibleWithIntegration(project, integration),
  );

  const setAssignment = (integrationResourceId: string, next: ResourceProjectAssignment) =>
    onAssignmentsChange(
      applyResourceAssignment({
        assignments,
        integrationResourceId,
        next,
        mappedResources,
        existingByResourceId,
        projectIntegrationsTruncated,
      }),
    );

  return (
    <div className="space-y-3">
      {(isTruncated(resources) || projectIntegrationsTruncated) && (
        <p className="text-sm text-muted-foreground">
          Showing the first 100 resources. Unlinked defaults are set to Skip to avoid duplicating
          projects on later pages.
        </p>
      )}
      {mappedResources.length === 0 && (
        <p className="text-sm text-muted-foreground">No resources available yet.</p>
      )}
      {mappedResources.map((resource) => {
        const spec = specsByKind[resource.kind];
        if (!spec) return null;
        const defaultName = defaultProjectNameFor(resource, spec);
        const selected = resolveResourceAssignment(
          assignments,
          resource.id,
          existingByResourceId,
          projectIntegrationsTruncated,
        );
        const existingAssignments = existingByResourceId[resource.id] ?? [];
        const additionalProjectCount = Math.max(0, existingAssignments.length - 1);
        const selectId = `integration-project-target-${resource.id}`;
        return (
          <div key={resource.id} className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px]">
              <label htmlFor={selectId} className="block text-sm font-medium">
                {resource.name}
              </label>
              <Select
                id={selectId}
                value={selected.projectSelection}
                onChange={(projectSelection) =>
                  setAssignment(resource.id, {
                    projectSelection,
                    isIdentity: resolveNextIsIdentity({
                      integrationResourceId: resource.id,
                      projectSelection,
                      assignments,
                      mappedResources,
                      mappedResourceIds,
                      existingByResourceId,
                      loadedProjectIntegrations,
                      projectIntegrationsTruncated,
                    }),
                  })
                }
                options={buildProjectSelectOptions({
                  defaultName,
                  compatibleProjects,
                  existingAssignments,
                })}
              />
              {additionalProjectCount > 0 && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Also linked to {additionalProjectCount} other{' '}
                  {additionalProjectCount === 1 ? 'project' : 'projects'}.
                </p>
              )}
            </div>
            {selected.projectSelection !== SKIP_RESOURCE && (
              <Checkbox
                labelClassName="flex items-center gap-1.5 text-sm"
                checked={selected.isIdentity}
                onChange={(event) =>
                  setAssignment(resource.id, {
                    ...selected,
                    isIdentity: event.target.checked,
                  })
                }
              >
                Project identity
              </Checkbox>
            )}
          </div>
        );
      })}
      <Button
        disabled={isPending || mappedResources.length === 0}
        onClick={() =>
          onSave(
            buildIntegrationProjectsSavePlan({
              mappedResources,
              specsByKind,
              assignments,
              existingByResourceId,
              projectIntegrationsTruncated,
            }),
          )
        }
      >
        Save projects
      </Button>
    </div>
  );
};
