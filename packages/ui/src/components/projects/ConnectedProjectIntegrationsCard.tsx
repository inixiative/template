/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  List,
  ListRow,
  SkeletonText,
} from '@template/ui/components/primitives';
import { IntegrationBadges } from '@template/ui/components/projects/IntegrationBadges';
import { ProjectIntegrationActions } from '@template/ui/components/projects/ProjectIntegrationActions';
import {
  ProjectIntegrationDetails,
  type RenderProjectIntegrationResources,
} from '@template/ui/components/projects/ProjectIntegrationDetails';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { useLoadedIntegrations } from '@template/ui/hooks/useLoadedIntegrations';
import { describeError } from '@template/ui/lib/describeError';
import { hydrateSettingTargetForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import { invalidateProjectIntegrationLists } from '@template/ui/lib/invalidateProjectIntegrationLists';
import {
  type ConnectableIntegrationScope,
  type IntegrationSummaryRecord,
  type ProjectIntegrationRecord,
  type ProjectRecord,
  projectIntegrationDeleteMutationFn,
  projectReadManyProjectIntegrationsQueryOptions,
} from '@template/ui/lib/projectContextQueries';
import { useAppStore } from '@template/ui/store';
import { useState } from 'react';

type ConnectedProjectIntegrationsCardProps = {
  project: ProjectRecord;
  scopes: ConnectableIntegrationScope[];
  renderProjectIntegrationResources?: RenderProjectIntegrationResources;
};

const skeletonItem = (
  <ListRow
    name={<SkeletonText width="10rem" />}
    badges={<IntegrationBadges provider="provider" ownerModel="organization" />}
    actions={<ProjectIntegrationActions />}
  />
);

export const ConnectedProjectIntegrationsCard = ({
  project,
  scopes,
  renderProjectIntegrationResources,
}: ConnectedProjectIntegrationsCardProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const tenantContext = useAppStore((state) => state.tenant.context);
  const permissions = useAppStore((state) => state.permissions);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const { integrationsById, hasLoadedAll } = useLoadedIntegrations(scopes);

  const disconnectMutation = useMutation({
    mutationFn: ({ id }: ProjectIntegrationRecord) =>
      projectIntegrationDeleteMutationFn({ path: { id } }),
    onSuccess: (_data, { id, integrationId }) => {
      setExpandedId((current) => (current === id ? null : current));
      invalidateProjectIntegrationLists(queryClient, { projectId: project.id, integrationId });
    },
  });

  const canDisconnect = (
    projectIntegration: ProjectIntegrationRecord,
    integration?: IntegrationSummaryRecord,
  ) =>
    permissions.check(
      'projectIntegration',
      hydrateSettingTargetForPermissions(
        'ProjectIntegration',
        { ...projectIntegration, project, ...(integration ? { integration } : {}) },
        auth,
        tenantContext,
      ),
      'delete',
    );

  const renderProjectIntegration = (projectIntegration: ProjectIntegrationRecord) => {
    const { id, integrationId } = projectIntegration;
    const integration = integrationsById[integrationId];
    const unlistedName = hasLoadedAll ? integrationId : undefined;
    const displayName = integration?.name ?? unlistedName;
    const isExpanded = expandedId === id;
    return (
      <ListRow
        key={id}
        testId={`connected-project-integration-${id}`}
        name={displayName ?? <SkeletonText width="10rem" />}
        badges={
          <IntegrationBadges
            provider={integration?.provider}
            ownerModel={integration?.ownerModel}
            projectOwnerModel={project.ownerModel}
          />
        }
        actions={
          <ProjectIntegrationActions
            displayName={displayName}
            isExpanded={isExpanded}
            canDisconnect={canDisconnect(projectIntegration, integration)}
            isDisconnecting={disconnectMutation.isPending && disconnectMutation.variables.id === id}
            onToggleDetails={() => setExpandedId(isExpanded ? null : id)}
            onDisconnect={() => disconnectMutation.mutate(projectIntegration)}
          />
        }
        details={
          isExpanded ? (
            <ProjectIntegrationDetails
              project={project}
              projectIntegration={projectIntegration}
              integration={integration}
              displayName={displayName}
              renderResources={renderProjectIntegrationResources}
            />
          ) : null
        }
      />
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connected integrations</CardTitle>
        <CardDescription>
          Integrations linked to {project.name}. Expand any integration to configure its
          project-specific settings and resources.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {disconnectMutation.error ? (
          <p role="alert" className="text-sm text-destructive">
            {describeError(disconnectMutation.error).message}
          </p>
        ) : null}
        <Skeleton query={projectReadManyProjectIntegrationsQueryOptions(project.id)}>
          {(projectIntegrations) => (
            <List
              items={projectIntegrations?.data}
              emptyMessage="No integrations are connected to this project yet."
              skeletonItem={skeletonItem}
              renderItem={renderProjectIntegration}
            />
          )}
        </Skeleton>
      </CardContent>
    </Card>
  );
};
