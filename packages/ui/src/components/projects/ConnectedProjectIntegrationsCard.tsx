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
import { describeError } from '@template/ui/lib/describeError';
import { hydrateSettingTargetForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import { invalidateProjectIntegrationLists } from '@template/ui/lib/invalidateProjectIntegrationLists';
import {
  type ProjectIntegrationRecord,
  type ProjectRecord,
  projectIntegrationDeleteMutationFn,
  projectReadManyProjectIntegrationsQueryOptions,
} from '@template/ui/lib/projectContextQueries';
import { useAppStore } from '@template/ui/store';
import { useState } from 'react';

type ConnectedProjectIntegrationsCardProps = {
  project: ProjectRecord;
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
  renderProjectIntegrationResources,
}: ConnectedProjectIntegrationsCardProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const tenantContext = useAppStore((state) => state.tenant.context);
  const permissions = useAppStore((state) => state.permissions);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const disconnectMutation = useMutation({
    mutationFn: ({ id }: ProjectIntegrationRecord) =>
      projectIntegrationDeleteMutationFn({ path: { id } }),
    onSuccess: (_data, { id, integrationId }) => {
      setExpandedId((current) => (current === id ? null : current));
      invalidateProjectIntegrationLists(queryClient, { projectId: project.id, integrationId });
    },
  });

  const canDisconnect = (projectIntegration: ProjectIntegrationRecord) =>
    permissions.check(
      'projectIntegration',
      hydrateSettingTargetForPermissions(
        'ProjectIntegration',
        { ...projectIntegration, project },
        auth,
        tenantContext,
      ),
      'delete',
    );

  const renderProjectIntegration = (projectIntegration: ProjectIntegrationRecord) => {
    const { id, integration } = projectIntegration;
    const isExpanded = expandedId === id;
    return (
      <ListRow
        key={id}
        testId={`connected-project-integration-${id}`}
        name={integration.name}
        badges={
          <IntegrationBadges
            provider={integration.provider}
            ownerModel={integration.ownerModel}
            ownerName={integration.userId === auth.user?.id ? 'You' : integration.user?.name}
            projectOwnerModel={project.ownerModel}
          />
        }
        actions={
          <ProjectIntegrationActions
            displayName={integration.name}
            isExpanded={isExpanded}
            canDisconnect={canDisconnect(projectIntegration)}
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
