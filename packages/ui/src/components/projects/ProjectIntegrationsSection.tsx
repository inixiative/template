/**
 * @atlas
 * @kind component
 * @partOf feature:project, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import type { HydratedRecord } from '@template/db';
import { List, ListRow, Skeleton, SkeletonSized, SkeletonText } from '@template/ui/components';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@template/ui/components/primitives';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import { useLoadedIntegrationScopes } from '@template/ui/hooks/useLoadedIntegrationScopes';
import { hydrateSettingTargetForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import { integrationProviderLabel } from '@template/ui/lib/integrationProviders';
import { ownerModelLabel } from '@template/ui/lib/ownerModelLabel';
import {
  connectableIntegrationScopesForProject,
  type IntegrationSummaryRecord,
  integrationReadManyProjectIntegrationsQueryOptions,
  type ProjectIntegrationRecord,
  type ProjectRecord,
  projectCreateProjectIntegrationMutationFn,
  projectIntegrationDeleteMutationFn,
  projectReadManyProjectIntegrationsQueryOptions,
} from '@template/ui/lib/projectContextQueries';
import { useAppStore } from '@template/ui/store';
import type * as React from 'react';
import { useMemo, useState } from 'react';

export type ProjectIntegrationResourcesSlotArgs = {
  project: ProjectRecord;
  projectIntegration: ProjectIntegrationRecord;
  integration?: IntegrationSummaryRecord;
};

export type ProjectIntegrationsSectionProps = {
  project: ProjectRecord;
  renderProjectIntegrationResources?: (
    args: ProjectIntegrationResourcesSlotArgs,
  ) => React.ReactNode;
};

const IntegrationBadges = ({
  provider,
  ownerModel,
  projectOwnerModel,
}: {
  provider?: string | null;
  ownerModel?: string | null;
  projectOwnerModel?: string | null;
}) => {
  const providerLabel = integrationProviderLabel(provider);
  const ownerLabel = ownerModel !== projectOwnerModel ? ownerModelLabel(ownerModel) : null;
  return (
    <>
      {providerLabel ? (
        <Badge variant="outline" className="text-[11px]">
          {providerLabel}
        </Badge>
      ) : null}
      {ownerLabel ? (
        <Badge variant="secondary" className="text-[11px]">
          {ownerLabel}
        </Badge>
      ) : null}
    </>
  );
};

const toggleDetailsAriaLabel = (displayName?: string, isExpanded?: boolean) => {
  if (!displayName) return undefined;
  return isExpanded ? `Hide ${displayName} configuration` : `Configure ${displayName}`;
};

const ConnectedIntegrationActions = ({
  displayName,
  isExpanded = false,
  canDisconnect = true,
  isDisconnecting = false,
  onToggleDetails,
  onDisconnect,
}: {
  displayName?: string;
  isExpanded?: boolean;
  canDisconnect?: boolean;
  isDisconnecting?: boolean;
  onToggleDetails?: () => void;
  onDisconnect?: () => void;
}) => (
  <div className="flex items-center gap-2">
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-expanded={isExpanded}
      aria-label={toggleDetailsAriaLabel(displayName, isExpanded)}
      onClick={onToggleDetails}
    >
      <Icon icon="lucide:settings-2" className="mr-1.5 h-4 w-4" />
      {isExpanded ? 'Hide' : 'Configure'}
    </Button>
    {canDisconnect ? (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isDisconnecting}
        aria-label={displayName ? `Disconnect ${displayName}` : undefined}
        onClick={onDisconnect}
      >
        <Icon icon="lucide:unlink" className="mr-1.5 h-4 w-4 text-destructive" />
        Disconnect
      </Button>
    ) : null}
  </div>
);

const ConnectIntegrationButton = ({
  displayName,
  isConnecting = false,
  onConnect,
}: {
  displayName?: string;
  isConnecting?: boolean;
  onConnect?: () => void;
}) => (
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

const connectIntegrationButtonSkeleton = <ConnectIntegrationButton />;

const connectedIntegrationSkeletonItem = (
  <ListRow
    name={<SkeletonText width="10rem" />}
    badges={<IntegrationBadges provider="provider" ownerModel="organization" />}
    actions={<ConnectedIntegrationActions />}
  />
);

const connectableIntegrationSkeletonItem = (
  <ListRow
    name={<SkeletonText width="10rem" />}
    badges={<IntegrationBadges provider="provider" />}
    actions={connectIntegrationButtonSkeleton}
  />
);

export const ProjectIntegrationsSection = ({
  project,
  renderProjectIntegrationResources,
}: ProjectIntegrationsSectionProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const tenantContext = useAppStore((state) => state.tenant.context);
  const permissions = useAppStore((state) => state.permissions);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const connectedQuery = projectReadManyProjectIntegrationsQueryOptions(project.id);
  const connected = useLoadedData(connectedQuery);
  const connectedIntegrationIds = new Set(connected?.data.map((row) => row.integrationId));

  const scopes = useMemo(
    () => connectableIntegrationScopesForProject(project, auth),
    [project, auth],
  );
  const loadedScopes = useLoadedIntegrationScopes(scopes);
  const isConnectable = (integration: IntegrationSummaryRecord) =>
    !connectedIntegrationIds.has(integration.id);
  const hasNothingToConnect =
    loadedScopes.isLoaded && ![...loadedScopes.integrationsById.values()].some(isConnectable);

  const connectMutation = useMutation({
    mutationFn: (integrationId: string) =>
      projectCreateProjectIntegrationMutationFn({
        path: { id: project.id },
        body: { integrationId },
      }),
    onSuccess: (_data, integrationId) => {
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: connectedQuery.queryKey });
      void queryClient.invalidateQueries({
        queryKey: integrationReadManyProjectIntegrationsQueryOptions(integrationId).queryKey,
      });
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to connect integration');
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (vars: { projectIntegrationId: string; integrationId: string }) =>
      projectIntegrationDeleteMutationFn({ path: { id: vars.projectIntegrationId } }),
    onSuccess: (_data, vars) => {
      setErrorMessage(null);
      setExpandedId((current) => (current === vars.projectIntegrationId ? null : current));
      void queryClient.invalidateQueries({ queryKey: connectedQuery.queryKey });
      void queryClient.invalidateQueries({
        queryKey: integrationReadManyProjectIntegrationsQueryOptions(vars.integrationId).queryKey,
      });
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to disconnect integration');
    },
  });

  const canConnectIntegration = (integration: IntegrationSummaryRecord): boolean => {
    const hydrated = hydrateSettingTargetForPermissions(
      'ProjectIntegration',
      {
        id: '',
        projectId: project.id,
        integrationId: integration.id,
        project: project as unknown as Record<string, unknown>,
        integration: integration as unknown as Record<string, unknown>,
      },
      auth,
      tenantContext,
    );
    return permissions.check('projectIntegration', hydrated, 'create');
  };

  const canDisconnectProjectIntegration = (
    pi: ProjectIntegrationRecord,
    integration?: IntegrationSummaryRecord,
  ): boolean => {
    const hydrated = hydrateSettingTargetForPermissions(
      'ProjectIntegration',
      {
        ...pi,
        project: project as unknown as Record<string, unknown>,
        ...(integration ? { integration: integration as unknown as Record<string, unknown> } : {}),
      },
      auth,
      tenantContext,
    );
    return permissions.check('projectIntegration', hydrated, 'delete');
  };

  const renderConnectableIntegration = (integration: IntegrationSummaryRecord) => (
    <ListRow
      key={integration.id}
      name={integration.name}
      badges={<IntegrationBadges provider={integration.provider} />}
      actions={
        <SkeletonSized skeleton={connectIntegrationButtonSkeleton}>
          {canConnectIntegration(integration) ? (
            <ConnectIntegrationButton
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
    <div className="space-y-6" data-testid="project-integrations-section">
      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Connected integrations</CardTitle>
          <CardDescription>
            Integrations linked to {project.name}. Expand any integration to configure its
            project-specific settings and resources.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Skeleton query={connectedQuery}>
            {(projectIntegrations) => (
              <List
                items={projectIntegrations?.data ?? []}
                emptyMessage="No integrations are connected to this project yet."
                skeletonItem={connectedIntegrationSkeletonItem}
                renderItem={(pi) => {
                  const integration = loadedScopes.integrationsById.get(pi.integrationId);
                  const isResolvingIntegration = !integration && loadedScopes.isLoading;
                  const displayName = integration?.name ?? pi.integrationId;
                  const isExpanded = expandedId === pi.id;
                  const piRecordForPermissions = {
                    ...pi,
                    project,
                    ...(integration ? { integration } : {}),
                  } as unknown as HydratedRecord;

                  return (
                    <ListRow
                      key={pi.id}
                      testId={`connected-project-integration-${pi.id}`}
                      name={isResolvingIntegration ? <SkeletonText width="10rem" /> : displayName}
                      badges={
                        <IntegrationBadges
                          provider={integration?.provider}
                          ownerModel={integration?.ownerModel}
                          projectOwnerModel={project.ownerModel}
                        />
                      }
                      actions={
                        <ConnectedIntegrationActions
                          displayName={isResolvingIntegration ? undefined : displayName}
                          isExpanded={isExpanded}
                          canDisconnect={canDisconnectProjectIntegration(pi, integration)}
                          isDisconnecting={
                            disconnectMutation.isPending &&
                            disconnectMutation.variables?.projectIntegrationId === pi.id
                          }
                          onToggleDetails={() =>
                            setExpandedId((current) => (current === pi.id ? null : pi.id))
                          }
                          onDisconnect={() =>
                            disconnectMutation.mutate({
                              projectIntegrationId: pi.id,
                              integrationId: pi.integrationId,
                            })
                          }
                        />
                      }
                      details={
                        isExpanded ? (
                          <div
                            className="mt-4 space-y-4 border-t pt-4"
                            data-testid={`project-integration-details-${pi.id}`}
                          >
                            <SettingTreeView
                              target={{
                                model: 'ProjectIntegration',
                                id: pi.id,
                                record: piRecordForPermissions,
                                integrationProvider: integration?.provider ?? undefined,
                              }}
                              title={`${displayName} settings`}
                            />

                            {renderProjectIntegrationResources ? (
                              <div data-testid={`project-integration-resources-${pi.id}`}>
                                {renderProjectIntegrationResources({
                                  project,
                                  projectIntegration: pi,
                                  integration,
                                })}
                              </div>
                            ) : (
                              <Card data-testid={`project-integration-resources-${pi.id}`}>
                                <CardHeader>
                                  <CardTitle className="text-base">Resources</CardTitle>
                                  <CardDescription>
                                    Integration resources attached to {project.name}.
                                  </CardDescription>
                                </CardHeader>
                                <CardContent>
                                  <p className="text-sm text-muted-foreground">
                                    No resources configured for this integration yet.
                                  </p>
                                </CardContent>
                              </Card>
                            )}
                          </div>
                        ) : null
                      }
                    />
                  );
                }}
              />
            )}
          </Skeleton>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Connect integration</CardTitle>
          <CardDescription>
            Choose from integrations available within this project&apos;s scope.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {scopes.map((scope) => (
            <Skeleton key={scope.key} query={queryOptions(scope)}>
              {(scopeIntegrations) => {
                const integrations = (scopeIntegrations?.data ?? []).filter(
                  (integration) =>
                    isConnectable(integration) &&
                    loadedScopes.scopeKeyByIntegrationId.get(integration.id) === scope.key,
                );
                if (scopeIntegrations && !integrations.length) return null;
                return (
                  <div className="space-y-2" data-testid={`connectable-scope-${scope.ownerModel}`}>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {scope.label}
                    </h3>
                    <List
                      items={integrations}
                      skeletonItem={connectableIntegrationSkeletonItem}
                      renderItem={renderConnectableIntegration}
                    />
                  </div>
                );
              }}
            </Skeleton>
          ))}
          {hasNothingToConnect ? (
            <p className="text-sm text-muted-foreground">
              No additional integrations are available to connect to this project.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
};
