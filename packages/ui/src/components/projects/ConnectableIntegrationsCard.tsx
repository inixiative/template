/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { pseudoRecord } from '@template/db/utils/pseudoRecord';
import { isProjectCompatibleWithIntegration } from '@template/shared/integrations/projectIntegrationOwner';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  List,
  ListRow,
  SkeletonSized,
  SkeletonText,
} from '@template/ui/components/primitives';
import { IntegrationBadges } from '@template/ui/components/projects/IntegrationBadges';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import { describeError } from '@template/ui/lib/describeError';
import { hydrateAndCheckPermission } from '@template/ui/lib/hydrateAndCheckPermission';
import { invalidateProjectIntegrationLists } from '@template/ui/lib/invalidateProjectIntegrationLists';
import {
  type IntegrationSummaryRecord,
  type ProjectRecord,
  projectCreateProjectIntegrationMutationFn,
  projectReadManyProjectIntegrationsQueryOptions,
  projectToConnectableIntegrationScopes,
} from '@template/ui/lib/projectContextQueries';
import { useAppStore } from '@template/ui/store';

type ConnectButtonProps = {
  displayName?: string;
  isConnecting?: boolean;
  onConnect?: () => void;
};

const ConnectButton = ({ displayName, isConnecting = false, onConnect }: ConnectButtonProps) => (
  <Button
    type="button"
    variant="outline"
    size="sm"
    disabled={isConnecting}
    aria-label={displayName ? `Connect ${displayName}` : undefined}
    onClick={onConnect}
  >
    <Icon icon="lucide:link" className="mr-1.5 h-4 w-4" />
    Connect
  </Button>
);

const connectButtonSkeleton = <ConnectButton />;

const skeletonItem = (
  <ListRow
    name={<SkeletonText width="10rem" />}
    badges={<IntegrationBadges provider="provider" />}
    actions={connectButtonSkeleton}
  />
);

type ConnectableIntegrationsCardProps = { project: ProjectRecord };

export const ConnectableIntegrationsCard = ({ project }: ConnectableIntegrationsCardProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const tenantContext = useAppStore((state) => state.tenant.context);
  const permissions = useAppStore((state) => state.permissions);
  const scopes = projectToConnectableIntegrationScopes(project, auth);

  const connectMutation = useMutation({
    mutationFn: (integrationId: string) =>
      projectCreateProjectIntegrationMutationFn({
        path: { id: project.id },
        body: { integrationId },
      }),
    onSuccess: (_data, integrationId) =>
      invalidateProjectIntegrationLists(queryClient, { projectId: project.id, integrationId }),
  });

  const canConnect = (integration: IntegrationSummaryRecord) =>
    hydrateAndCheckPermission(
      permissions,
      'projectIntegration',
      pseudoRecord('ProjectIntegration', {
        projectId: project.id,
        integrationId: integration.id,
        project,
        integration,
      }),
      'create',
      auth,
      tenantContext,
    );

  const renderIntegration = (integration: IntegrationSummaryRecord) => (
    <ListRow
      key={integration.id}
      name={integration.name}
      badges={<IntegrationBadges provider={integration.provider} />}
      actions={
        <SkeletonSized skeleton={connectButtonSkeleton}>
          {canConnect(integration) ? (
            <ConnectButton
              displayName={integration.name}
              isConnecting={
                connectMutation.isPending && connectMutation.variables === integration.id
              }
              onConnect={() => connectMutation.mutate(integration.id)}
            />
          ) : (
            <span className="text-xs text-muted-foreground">Read-only</span>
          )}
        </SkeletonSized>
      }
    />
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connect integration</CardTitle>
        <CardDescription>
          Choose from integrations available within this project&apos;s scope.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {connectMutation.error ? (
          <p role="alert" className="text-sm text-destructive">
            {describeError(connectMutation.error).message}
          </p>
        ) : null}
        <Skeleton query={projectReadManyProjectIntegrationsQueryOptions(project.id)}>
          {(projectIntegrations) => (
            <div className="space-y-5">
              {scopes.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No integrations are available to connect to this project.
                </p>
              )}
              {scopes.map((scope) => (
                <div
                  key={scope.key}
                  className="space-y-2"
                  data-testid={`connectable-scope-${scope.ownerModel}`}
                >
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {scope.label}
                  </h3>
                  <Skeleton query={scope.query}>
                    {(integrations) => (
                      <List
                        items={
                          projectIntegrations &&
                          integrations?.filter(
                            (integration) =>
                              isProjectCompatibleWithIntegration(project, integration) &&
                              !projectIntegrations.data.some(
                                (row) => row.integrationId === integration.id,
                              ),
                          )
                        }
                        emptyMessage="No other integrations to connect."
                        skeletonItem={skeletonItem}
                        renderItem={renderIntegration}
                      />
                    )}
                  </Skeleton>
                </div>
              ))}
            </div>
          )}
        </Skeleton>
      </CardContent>
    </Card>
  );
};
