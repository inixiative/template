/**
 * @atlas
 * @kind component
 * @partOf feature:integrations, feature:project, primitive:ui
 * @uses primitive:sdk, primitive:ui
 */
import { useQueryClient } from '@tanstack/react-query';
import { isProjectCompatibleWithIntegration } from '@template/shared/integrations/projectIntegrationOwner';
import {
  type ProjectResourceSpec,
  projectResourceSpecsFor,
} from '@template/shared/integrations/projectResourceSpecs';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormErrorAlert,
  Select,
  SkeletonText,
} from '@template/ui/components/primitives';
import {
  applyResourceAssignment,
  buildIntegrationProjectsSavePlan,
  buildProjectSelectOptions,
  defaultProjectNameFor,
  indexExistingAssignments,
  type ResourceProjectAssignment,
  resolveNextIsIdentity,
  resolveResourceAssignment,
  SKIP_RESOURCE,
} from '@template/ui/components/projects/integrationProjectsAssignments';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import { describeError } from '@template/ui/lib/describeError';
import {
  type IntegrationSummaryRecord,
  integrationCreateManyProjectIntegrationsMutationFn,
  integrationReadManyIntegrationResourcesQueryOptions,
  integrationReadManyProjectIntegrationsQueryOptions,
  type ProjectRecord,
  projectIntegrationResourceDeleteMutationFn,
} from '@template/ui/lib/projectContextQueries';
import { keyBy } from 'es-toolkit';
import { useEffect, useMemo, useState } from 'react';

export type IntegrationProjectsSetupIntegration = Pick<
  IntegrationSummaryRecord,
  'id' | 'name' | 'provider' | 'userId' | 'organizationId' | 'spaceId'
>;

export type IntegrationProjectsSetupProps = {
  integration: IntegrationProjectsSetupIntegration;
  projects: readonly ProjectRecord[];
  projectResourceSpecs?: readonly ProjectResourceSpec[];
  onRefreshResources?: () => Promise<unknown>;
  refreshLabel?: string;
  onComplete?: () => void;
  onSkip?: () => void;
};

export const IntegrationProjectsSetup = ({
  integration,
  projects,
  projectResourceSpecs,
  onRefreshResources,
  refreshLabel = 'Refresh',
  onComplete,
  onSkip,
}: IntegrationProjectsSetupProps) => {
  const queryClient = useQueryClient();
  const specs = useMemo(
    () => projectResourceSpecs ?? projectResourceSpecsFor(integration.provider),
    [projectResourceSpecs, integration.provider],
  );
  const specsByKind = useMemo(() => keyBy(specs, (item) => item.kind), [specs]);

  const resourcesQuery = integrationReadManyIntegrationResourcesQueryOptions(integration.id);
  const projectIntegrationsQuery = integrationReadManyProjectIntegrationsQueryOptions(
    integration.id,
  );
  const resources = useLoadedData(resourcesQuery);
  const projectIntegrations = useLoadedData(projectIntegrationsQuery);

  const [assignments, setAssignments] = useState<Record<string, ResourceProjectAssignment>>({});
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setAssignments({});
    setNotice('');
    setErrorMessage('');
  }, [integration.id]);

  const compatibleProjects = useMemo(
    () => projects.filter((project) => isProjectCompatibleWithIntegration(project, integration)),
    [projects, integration],
  );

  const mappedResources = useMemo(
    () =>
      (resources?.data ?? []).filter(
        (resource) => resource.status === 'tracked' && Boolean(specsByKind[resource.kind]),
      ),
    [resources, specsByKind],
  );

  const mappedResourceIds = useMemo(
    () => new Set(mappedResources.map((resource) => resource.id)),
    [mappedResources],
  );

  const loadedProjectIntegrations = projectIntegrations?.data ?? [];
  const existingByResourceId = useMemo(
    () => indexExistingAssignments(loadedProjectIntegrations),
    [loadedProjectIntegrations],
  );

  const projectIntegrationsTruncated = (projectIntegrations?.pagination?.totalPages ?? 1) > 1;
  const resourcesTruncated = (resources?.pagination?.totalPages ?? 1) > 1;

  if (specs.length === 0) return null;

  const isLoaded = Boolean(resources && projectIntegrations);

  const setAssignment = (integrationResourceId: string, next: ResourceProjectAssignment) =>
    setAssignments((prev) =>
      applyResourceAssignment({
        assignments: prev,
        integrationResourceId,
        next,
        mappedResources,
        existingByResourceId,
        projectIntegrationsTruncated,
      }),
    );

  const handleSaveProjects = async () => {
    setPending(true);
    setNotice('');
    setErrorMessage('');
    let mutated = false;
    try {
      const { projectIntegrationResourceIdsToDelete, payload } = buildIntegrationProjectsSavePlan({
        mappedResources,
        specsByKind,
        assignments,
        existingByResourceId,
        projectIntegrationsTruncated,
      });

      for (const projectIntegrationResourceId of projectIntegrationResourceIdsToDelete) {
        await projectIntegrationResourceDeleteMutationFn({
          path: { id: projectIntegrationResourceId },
        });
        mutated = true;
      }

      if (payload.length > 0) {
        await integrationCreateManyProjectIntegrationsMutationFn({
          path: { id: integration.id },
          body: payload,
        });
        mutated = true;
      }

      setAssignments({});
      setNotice('Projects saved.');
      onComplete?.();
    } catch (error) {
      setErrorMessage(describeError(error, 'Failed to save projects.').message);
    } finally {
      if (mutated) {
        await queryClient.invalidateQueries({
          queryKey: projectIntegrationsQuery.queryKey,
        });
      }
      setPending(false);
    }
  };

  const handleRefreshResources = async () => {
    if (!onRefreshResources) return;
    setPending(true);
    setNotice('');
    setErrorMessage('');
    try {
      await onRefreshResources();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: resourcesQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: projectIntegrationsQuery.queryKey }),
      ]);
      setAssignments({});
      setNotice('Resources refreshed.');
    } catch (error) {
      setErrorMessage(describeError(error, 'Failed to refresh resources.').message);
    } finally {
      setPending(false);
    }
  };

  const renderResources = () => {
    if (!isLoaded)
      return (
        <div aria-busy="true" className="space-y-2">
          <SkeletonText widthIndex={0} />
          <SkeletonText widthIndex={1} />
          <SkeletonText widthIndex={2} />
        </div>
      );
    return (
      <>
        {(resourcesTruncated || projectIntegrationsTruncated) && (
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
                <label className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.isIdentity}
                    onChange={(event) =>
                      setAssignment(resource.id, {
                        ...selected,
                        isIdentity: event.target.checked,
                      })
                    }
                  />
                  Project identity
                </label>
              )}
            </div>
          );
        })}
      </>
    );
  };

  const singleSpec = specs.length === 1 ? specs[0] : undefined;
  const sectionHeading = singleSpec ? `${singleSpec.pluralLabel} as projects` : 'Set up projects';

  return (
    <Card>
      <CardHeader>
        <CardTitle>{sectionHeading}</CardTitle>
        <CardDescription>
          Create a project for each resource {integration.name} reaches, link it to an existing
          project, or skip it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Skeleton query={resourcesQuery} errorMessage="Failed to load integration resources.">
          {() => (
            <Skeleton
              query={projectIntegrationsQuery}
              errorMessage="Failed to load integration resources."
            >
              {renderResources}
            </Skeleton>
          )}
        </Skeleton>
        {errorMessage && <FormErrorAlert message={errorMessage} />}
        {notice && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice}
          </p>
        )}
        <div className="flex gap-2">
          <Button
            disabled={pending || !isLoaded || mappedResources.length === 0}
            onClick={() => void handleSaveProjects()}
          >
            Save projects
          </Button>
          {onRefreshResources && (
            <Button
              variant="secondary"
              disabled={pending}
              onClick={() => void handleRefreshResources()}
            >
              {refreshLabel}
            </Button>
          )}
          {onSkip && (
            <Button variant="ghost" disabled={pending} onClick={onSkip}>
              Skip for now
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
