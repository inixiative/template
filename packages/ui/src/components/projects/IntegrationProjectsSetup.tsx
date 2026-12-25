/**
 * @atlas
 * @kind component
 * @partOf feature:integrations, feature:project, primitive:ui
 * @uses primitive:sdk, primitive:ui
 */
import { useQueryClient } from '@tanstack/react-query';
import {
  type ProjectResourceSpec,
  projectResourceSpecsFor,
} from '@template/shared/integrations/projectResourceSpecs';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  FormErrorAlert,
} from '@template/ui/components/primitives';
import type {
  IntegrationProjectsSavePlan,
  ResourceProjectAssignment,
} from '@template/ui/components/projects/integrationProjectsAssignments';
import { ResourceAssignments } from '@template/ui/components/projects/ResourceAssignments';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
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
  const [assignments, setAssignments] = useState<Record<string, ResourceProjectAssignment>>({});
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setAssignments({});
    setNotice('');
    setErrorMessage('');
  }, [integration.id]);

  if (specs.length === 0) return null;

  const handleSaveProjects = async ({
    projectIntegrationResourceIdsToDelete,
    payload,
  }: IntegrationProjectsSavePlan) => {
    setPending(true);
    setNotice('');
    setErrorMessage('');
    let mutated = false;
    try {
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
      <CardContent>
        <Skeleton query={resourcesQuery} errorMessage="Failed to load integration resources.">
          {(resources) => (
            <Skeleton
              query={projectIntegrationsQuery}
              errorMessage="Failed to load integration resources."
            >
              {(projectIntegrations) => (
                <ResourceAssignments
                  integration={integration}
                  projects={projects}
                  specsByKind={specsByKind}
                  resources={resources}
                  projectIntegrations={projectIntegrations}
                  assignments={assignments}
                  onAssignmentsChange={setAssignments}
                  isPending={pending}
                  onSave={(plan) => void handleSaveProjects(plan)}
                />
              )}
            </Skeleton>
          )}
        </Skeleton>
      </CardContent>
      <CardFooter className="flex-wrap gap-2 empty:hidden">
        {errorMessage && (
          <div className="w-full">
            <FormErrorAlert message={errorMessage} />
          </div>
        )}
        {notice && (
          <p role="status" className="w-full text-sm text-muted-foreground">
            {notice}
          </p>
        )}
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
      </CardFooter>
    </Card>
  );
};
