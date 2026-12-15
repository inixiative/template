/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { providerAuthenticatesThroughIntegrationFamily } from '@inixiative/integrations/catalog/providerAuthenticatesThroughIntegrationFamily';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import type { HydratedRecord, IntegrationOwnerModel } from '@template/db';
import {
  integrationReadManyProjectIntegrations,
  type MeCreateIntegrationData,
  type MeReadManyIntegrationsResponse,
  type OrganizationReadManyIntegrationsResponse,
  type SpaceReadManyIntegrationsResponse,
} from '@template/sdk';
import { integrationFamilyName } from '@template/shared/integrations/integrationFamilyName';
import { settingResourceKindsOf, settingsIn } from '@template/shared/settings';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Page,
  SkeletonStatus,
  skeletonAttributes,
  Tabs,
  tabElementId,
} from '@template/ui/components';
import { CreateIntegrationModal } from '@template/ui/components/settings/CreateIntegrationModal';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import {
  createOptimisticListTarget,
  OPTIMISTIC_ID,
  useHasTenantMembership,
  useOptimisticMutation,
  useOwnerIntegrationFamilies,
  useOwnerIntegrations,
  useSectionOpen,
} from '@template/ui/hooks';
import { apiBatchQuery } from '@template/ui/lib/batch/apiBatchQuery';
import { usePrefetchBatchQueries } from '@template/ui/lib/batch/usePrefetchBatchQueries';
import { invalidateUnfinishedActiveFlow } from '@template/ui/lib/flows/invalidateUnfinishedActiveFlow';
import { integrationContextQueries } from '@template/ui/lib/integrationContextQueries';
import { integrationFamilyLabel } from '@template/ui/lib/integrationFamilyLabel';
import {
  customIntegration,
  type IntegrationProvider,
  integrationProviders,
  integrationProviderValues,
} from '@template/ui/lib/integrationProviders';
import { useSettingCatalog } from '@template/ui/lib/masterData';
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import { permissionCheckTargetForTenantContext } from '@template/ui/lib/permissionCheckTargetForTenantContext';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { partition } from 'lodash-es';
import { type ReactNode, useEffect, useMemo, useState } from 'react';

type Integration =
  | MeReadManyIntegrationsResponse['data'][number]
  | OrganizationReadManyIntegrationsResponse['data'][number]
  | SpaceReadManyIntegrationsResponse['data'][number];

type LinkedProject = {
  projectIntegrationId: string;
  projectId: string;
  projectName: string;
};

type ProviderStatus = 'connected' | 'notConnected' | 'disabled';

const statusLabels: Record<ProviderStatus, string> = {
  connected: 'Connected',
  notConnected: 'Not connected',
  disabled: 'Disabled',
};

export type IntegrationConnectFlowProps = {
  context: AuthenticatedContext;
  ownership?: MyMembershipOwnership;
  onClose: () => void;
  onConnected: () => void;
};

export type IntegrationConnectFlows = Partial<
  Record<IntegrationProvider, (props: IntegrationConnectFlowProps) => ReactNode>
>;

export type ProviderFitsOwner = (
  provider: IntegrationProvider,
  ownerModel: IntegrationOwnerModel,
) => boolean;

const everyProviderFitsEveryOwner: ProviderFitsOwner = () => true;

type IntegrationsPageProps = {
  connectFlows?: IntegrationConnectFlows;
  providerFitsOwner?: ProviderFitsOwner;
  actions?: ReactNode;
  onOpenIntegration?: (integration: Integration) => void;
  onOpenProject?: (projectId: string) => void;
  integrationsPath?: string;
};

const providerStatus = (integrationCount: number, enabled: boolean): ProviderStatus => {
  if (integrationCount > 0) return 'connected';
  if (enabled) return 'notConnected';
  return 'disabled';
};

const providerDisplayState = ({
  provider,
  integrationCount,
  canConnect,
  isError,
}: {
  provider: IntegrationProvider | null;
  integrationCount: number;
  canConnect: boolean;
  isError: boolean;
}) => {
  const enabled = canConnect && !isError;
  const { label, icon } = provider ? integrationProviders[provider] : customIntegration;
  const status = statusLabels[providerStatus(integrationCount, enabled)];
  const isInbound = Boolean(provider && findProvider(provider)?.inbound);
  const showConnectButton = !isInbound || enabled;
  return { enabled, label, icon, status, showConnectButton };
};

type ConnectedProviderGroupProps = {
  provider: IntegrationProvider | null;
  integrations: Integration[];
  linkedProjectsByIntegrationId: ReadonlyMap<string, readonly LinkedProject[]>;
  isLoading: boolean;
  isError: boolean;
  canConnect: boolean;
  canManage: boolean;
  hasIntegrationSettings: boolean;
  sectionId: string;
  renderConnect: (close: () => void) => ReactNode;
  onDelete: (integration: Integration) => void;
  onOpenIntegration?: (integration: Integration) => void;
  onOpenProject: (projectId: string) => void;
  integrationsPath: string;
};

const ConnectedProviderGroup = ({
  provider,
  integrations,
  linkedProjectsByIntegrationId,
  isLoading,
  isError,
  canConnect,
  canManage,
  hasIntegrationSettings,
  sectionId,
  renderConnect,
  onDelete,
  onOpenIntegration,
  onOpenProject,
  integrationsPath,
}: ConnectedProviderGroupProps) => {
  const [isConnectOpen, setConnectOpen] = useSectionOpen(sectionId);
  const [expandedGroupOverride, setExpandedGroupOverride] = useState<boolean | null>(null);
  const [openSettingsIntegrationId, setOpenSettingsIntegrationId] = useState<string | null>(null);
  const [openProjectsIntegrationId, setOpenProjectsIntegrationId] = useState<string | null>(null);
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const { enabled, label, icon, status, showConnectButton } = providerDisplayState({
    provider,
    integrationCount: integrations.length,
    canConnect,
    isError,
  });
  const isCollapsible = integrations.length > 2;
  const isGroupExpanded = expandedGroupOverride ?? !isCollapsible;
  const connectPanel = isConnectOpen && enabled && renderConnect(() => setConnectOpen(false));

  return (
    <div
      data-key={provider ?? 'custom'}
      className="divide-y overflow-hidden rounded-lg border bg-card/50"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-muted/25 px-4 py-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <Icon icon={icon} className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 truncate text-sm font-medium">{label}</span>
          <Badge variant="secondary" className="font-mono text-[11px]">
            {integrations.length}
            <span className="sr-only"> connected</span>
          </Badge>
          {provider && !isError ? (
            <span
              className="font-mono text-[11px] text-muted-foreground"
              {...skeletonAttributes(isLoading)}
            >
              {status}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isCollapsible ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={isGroupExpanded}
              onClick={() => setExpandedGroupOverride(!isGroupExpanded)}
            >
              <Icon
                icon={isGroupExpanded ? 'lucide:chevron-up' : 'lucide:chevron-down'}
                className="mr-1 h-4 w-4"
              />
              {isGroupExpanded ? 'Hide' : `Show ${integrations.length}`}
            </Button>
          ) : null}
          {showConnectButton ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!enabled}
              aria-label={provider ? `Connect ${label}` : 'Add custom'}
              onClick={() => setConnectOpen(true)}
            >
              <Icon icon="lucide:plus" className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
      </div>

      {isGroupExpanded
        ? integrations.map((integration) => {
            const linkedProjects = linkedProjectsByIntegrationId.get(integration.id) ?? [];
            const isProjectsOpen = openProjectsIntegrationId === integration.id;
            const isSettingsOpen =
              hasIntegrationSettings && openSettingsIntegrationId === integration.id;

            return (
              <div
                key={integration.id}
                data-testid="integration-row"
                className="px-4 py-2.5 transition-colors hover:bg-muted/25"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
                    {onOpenIntegration ? (
                      <button
                        type="button"
                        className="min-w-0 max-w-full truncate text-left text-sm font-medium hover:underline"
                        onClick={() => onOpenIntegration(integration)}
                      >
                        {integration.name}
                      </button>
                    ) : (
                      <span className="min-w-0 truncate text-sm font-medium">
                        {integration.name}
                      </span>
                    )}
                    {linkedProjects.length > 0 ? (
                      <button
                        type="button"
                        aria-expanded={isProjectsOpen}
                        onClick={() =>
                          setOpenProjectsIntegrationId((current) =>
                            current === integration.id ? null : integration.id,
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <span>
                          {linkedProjects.length}{' '}
                          {linkedProjects.length === 1 ? 'project' : 'projects'}
                        </span>
                        <Icon
                          icon={isProjectsOpen ? 'lucide:chevron-up' : 'lucide:chevron-down'}
                          className="h-3 w-3"
                          aria-hidden
                        />
                      </button>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="mr-1 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                      {new Date(integration.createdAt).toLocaleDateString()}
                    </span>
                    {integration.integrationFamilyId ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Family settings for ${integration.name}`}
                        title="Family settings"
                        onClick={() =>
                          navigateKeepingSearchParams(
                            `${integrationsPath}/families/${integration.integrationFamilyId}`,
                            'context',
                          )
                        }
                      >
                        <Icon icon="lucide:network" className="h-4 w-4" />
                      </Button>
                    ) : null}
                    {hasIntegrationSettings ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Settings for ${integration.name}`}
                        onClick={() =>
                          setOpenSettingsIntegrationId((current) =>
                            current === integration.id ? null : integration.id,
                          )
                        }
                      >
                        <Icon icon="lucide:settings" className="h-4 w-4" />
                      </Button>
                    ) : null}
                    {canManage ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${integration.name}`}
                        onClick={() => onDelete(integration)}
                      >
                        <Icon icon="lucide:trash-2" className="h-4 w-4 text-destructive" />
                      </Button>
                    ) : null}
                  </div>
                </div>

                {isProjectsOpen && linkedProjects.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t pt-2.5">
                    <span className="mr-1 text-xs text-muted-foreground">Linked projects:</span>
                    {linkedProjects.map((project) => (
                      <button
                        key={project.projectIntegrationId}
                        type="button"
                        onClick={() => onOpenProject(project.projectId)}
                        className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                      >
                        <Icon
                          icon="lucide:folder-git-2"
                          className="h-3 w-3 text-muted-foreground"
                        />
                        {project.projectName}
                      </button>
                    ))}
                  </div>
                ) : null}

                {isSettingsOpen ? (
                  <div className="mt-3 border-t pt-3">
                    <SettingTreeView
                      target={{
                        model: 'Integration',
                        id: integration.id,
                        record: integration as unknown as HydratedRecord,
                        integrationProvider: integration.provider ?? undefined,
                      }}
                      title={`${integration.name} settings`}
                    />
                  </div>
                ) : null}
              </div>
            );
          })
        : null}

      {connectPanel ? <div className="p-4">{connectPanel}</div> : null}
    </div>
  );
};

type AvailableProviderTileProps = {
  provider: IntegrationProvider | null;
  isLoading: boolean;
  isError: boolean;
  canConnect: boolean;
  sectionId: string;
  renderConnect: (close: () => void) => ReactNode;
};

const AvailableProviderTile = ({
  provider,
  isLoading,
  isError,
  canConnect,
  sectionId,
  renderConnect,
}: AvailableProviderTileProps) => {
  const [isConnectOpen, setConnectOpen] = useSectionOpen(sectionId);
  const { enabled, label, icon, status, showConnectButton } = providerDisplayState({
    provider,
    integrationCount: 0,
    canConnect,
    isError,
  });
  const connectPanel = isConnectOpen && enabled && renderConnect(() => setConnectOpen(false));

  return (
    <div
      data-key={provider ?? 'custom'}
      className={
        connectPanel
          ? 'col-span-full space-y-3 rounded-lg border bg-card/60 p-3.5'
          : 'rounded-lg border bg-card/40 p-3 transition-colors hover:bg-muted/25'
      }
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <Icon icon={icon} className="h-4 w-4 shrink-0" aria-hidden />
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="truncate text-sm font-medium">{label}</span>
            {provider && !isError ? (
              <span
                className="shrink-0 font-mono text-[11px] text-muted-foreground"
                {...skeletonAttributes(isLoading)}
              >
                {status}
              </span>
            ) : null}
          </div>
        </div>
        {showConnectButton ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!enabled}
            aria-label={provider ? `Connect ${label}` : 'Add custom'}
            onClick={() => setConnectOpen(true)}
          >
            <Icon icon="lucide:plus" className="h-4 w-4" />
          </Button>
        ) : null}
      </div>
      {connectPanel ? <div className="border-t pt-3">{connectPanel}</div> : null}
    </div>
  );
};

type IntegrationOwnerSectionProps = {
  context: AuthenticatedContext;
  ownership?: MyMembershipOwnership;
  connectFlows: IntegrationConnectFlows;
  providerFitsOwner: ProviderFitsOwner;
  sectionKey: string;
  title?: string;
  description?: string;
  onOpenIntegration?: (integration: Integration) => void;
  onOpenProject: (projectId: string) => void;
  integrationsPath: string;
};

const IntegrationOwnerSection = ({
  context,
  ownership,
  connectFlows,
  providerFitsOwner,
  sectionKey,
  title,
  description,
  onOpenIntegration,
  onOpenProject,
  integrationsPath,
}: IntegrationOwnerSectionProps) => {
  const queryClient = useQueryClient();
  const [providerSearch, setProviderSearch] = useState('');
  const permissions = useAppStore((state) => state.permissions);
  const { catalog } = useSettingCatalog();
  const hasIntegrationSettings = (provider: IntegrationProvider | null) =>
    Boolean(
      catalog &&
        settingsIn(catalog.trees.Integration, settingResourceKindsOf('Integration', { provider }))
          .length > 0,
    );
  const integrationQueries = integrationContextQueries(context, ownership);
  const ownerIntegrations = useOwnerIntegrations(context, Boolean(ownership?.ownedByMyMembership));
  const ownerIntegrationFamilies = useOwnerIntegrationFamilies(
    context,
    Boolean(ownership?.ownedByMyMembership),
  );
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );

  const persistedIntegrations = useMemo(
    () => ownerIntegrations.integrations.filter((integration) => integration.id !== OPTIMISTIC_ID),
    [ownerIntegrations.integrations],
  );
  const linkedProjectQueries = useMemo(
    () =>
      persistedIntegrations.map((integration) => ({
        ...apiBatchQuery(integrationReadManyProjectIntegrations<true>, {
          path: { id: integration.id },
          query: { pageSize: 100 },
        }),
        retry: false,
        throwOnError: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        meta: { skipErrorToast: true },
      })),
    [persistedIntegrations],
  );
  usePrefetchBatchQueries(linkedProjectQueries);
  const linkedProjectResults = useQueries({ queries: linkedProjectQueries });

  const linkedProjectsByIntegrationId = useMemo(() => {
    const map = new Map<string, LinkedProject[]>();
    persistedIntegrations.forEach((integration, index) => {
      const rows = linkedProjectResults[index]?.data?.data ?? [];
      if (!rows.length) return;
      map.set(
        integration.id,
        rows.map((row) => ({
          projectIntegrationId: row.id,
          projectId: row.projectId,
          projectName: row.project?.name ?? row.projectId,
        })),
      );
    });
    return map;
  }, [persistedIntegrations, linkedProjectResults]);

  const integrationsOfProvider = (provider: IntegrationProvider | null) =>
    ownerIntegrations.integrations.filter((integration) => integration.provider === provider);
  const canManage =
    ownership?.ownedByMyMembership ||
    permissions.check(...permissionCheckTargetForTenantContext(context), 'manage');

  const refreshIntegrations = () =>
    queryClient.invalidateQueries({ queryKey: integrationQueries.readManyQueryKey() });

  const createMutation = useOptimisticMutation({
    mutationFn: integrationQueries.create.mutationFn,
    targets: [
      createOptimisticListTarget<Integration>({
        queryKey: ownerIntegrations.queryKey,
        operation: 'create',
      }),
    ],
  });

  const deleteMutation = useOptimisticMutation({
    mutationFn: integrationQueries.delete.mutationFn,
    targets: [
      createOptimisticListTarget<Integration>({
        queryKey: ownerIntegrations.queryKey,
        operation: 'delete',
      }),
    ],
  });

  const handleCreate = (
    body: Pick<MeCreateIntegrationData['body'], 'name' | 'provider' | 'integrationFamilyId'>,
  ) => {
    createMutation.mutate({ body });
  };

  const handleDelete = (integration: Integration) =>
    deleteMutation.mutate({ path: { id: integration.id } });

  const canConnectProvider = (provider: IntegrationProvider) =>
    canManage && (Boolean(connectFlows[provider]) || integrationProviders[provider].directConnect);

  const sectionIdPrefix = sectionKey === 'member' ? 'member-' : '';

  const renderConnect = (provider: IntegrationProvider | null) => (close: () => void) => {
    const ConnectFlow = provider ? connectFlows[provider] : undefined;
    if (!ConnectFlow) {
      const key = findProvider(provider)?.integrationFamily;
      const familiesOfKey = ownerIntegrationFamilies.integrationFamilies.filter(
        (integrationFamily) => integrationFamily.key === key,
      );
      if (key && ownerIntegrationFamilies.isLoading) return <SkeletonStatus isLoading />;
      if (
        provider &&
        key &&
        !familiesOfKey.length &&
        providerAuthenticatesThroughIntegrationFamily(provider)
      )
        return (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm">
            <span>
              {integrationProviders[provider].label} signs in through a {integrationFamilyName(key)}{' '}
              family. Set one up first.
            </span>
            <Button
              type="button"
              size="sm"
              onClick={() => navigateKeepingSearchParams(`${integrationsPath}/families`, 'context')}
            >
              Set up a {integrationFamilyName(key)} family
            </Button>
          </div>
        );
      return (
        <CreateIntegrationModal
          provider={provider}
          integrationFamilyChoices={familiesOfKey.map((integrationFamily) => ({
            value: integrationFamily.id,
            label: integrationFamilyLabel(integrationFamily),
          }))}
          onClose={close}
          onSubmit={handleCreate}
        />
      );
    }
    return (
      <ConnectFlow
        context={context}
        ownership={ownership}
        onClose={close}
        onConnected={() => {
          close();
          void refreshIntegrations();
          invalidateUnfinishedActiveFlow(queryClient);
        }}
      />
    );
  };

  const fittingProviders = integrationProviderValues.filter((provider) =>
    providerFitsOwner(provider, integrationQueries.owner.ownerModel),
  );
  const allProviders: Array<IntegrationProvider | null> = [...fittingProviders, null];
  const [connectedProviders, availableProviders] = partition(
    allProviders,
    (provider) => integrationsOfProvider(provider).length > 0,
  );
  const searchedName = providerSearch.trim().toLowerCase();
  const matchesSearch = (provider: IntegrationProvider | null) => {
    if (!searchedName) return true;
    const label = provider ? integrationProviders[provider].label : customIntegration.label;
    return label.toLowerCase().includes(searchedName);
  };
  const filteredAvailable = availableProviders.filter(matchesSearch);
  const searchMatchedConnected =
    searchedName !== '' && connectedProviders.some((provider) => matchesSearch(provider));
  const providerSearchId = `${sectionIdPrefix}provider-search`;

  return (
    <section className="space-y-6" data-testid={`integrations-section-${sectionKey}`}>
      {title || description ? (
        <div className="space-y-0.5">
          {title ? <h2 className="text-sm font-semibold">{title}</h2> : null}
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
      ) : null}

      <SkeletonStatus isLoading={ownerIntegrations.isLoading} />
      {ownerIntegrations.isError ? (
        <p role="alert" className="text-xs text-destructive">
          Integrations could not be loaded.
        </p>
      ) : null}

      {connectedProviders.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Connected integrations</CardTitle>
            <CardDescription>
              Connected accounts and services. Expand a project count to jump straight to linked
              projects.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {connectedProviders.map((provider) => (
              <ConnectedProviderGroup
                key={provider ?? 'custom'}
                provider={provider}
                integrations={integrationsOfProvider(provider)}
                linkedProjectsByIntegrationId={linkedProjectsByIntegrationId}
                isLoading={ownerIntegrations.isLoading}
                isError={ownerIntegrations.isError}
                canConnect={provider ? canConnectProvider(provider) : canManage}
                canManage={canManage}
                hasIntegrationSettings={hasIntegrationSettings(provider)}
                sectionId={`${sectionIdPrefix}${provider ? `connect-${provider}` : 'add-custom'}`}
                renderConnect={renderConnect(provider)}
                onDelete={handleDelete}
                onOpenIntegration={onOpenIntegration}
                onOpenProject={onOpenProject}
                integrationsPath={integrationsPath}
              />
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between space-y-0">
          <div className="space-y-1">
            <CardTitle>Available integrations</CardTitle>
            <CardDescription>Connect another service or add a custom integration.</CardDescription>
          </div>
          {availableProviders.length > 4 ? (
            <div className="w-full sm:w-64">
              <Label htmlFor={providerSearchId} className="sr-only">
                Search providers
              </Label>
              <Input
                id={providerSearchId}
                type="search"
                value={providerSearch}
                onChange={(event) => setProviderSearch(event.target.value)}
                placeholder="Search providers…"
              />
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3">
          {filteredAvailable.length > 0 ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {filteredAvailable.map((provider) => (
                <AvailableProviderTile
                  key={provider ?? 'custom'}
                  provider={provider}
                  isLoading={ownerIntegrations.isLoading}
                  isError={ownerIntegrations.isError}
                  canConnect={provider ? canConnectProvider(provider) : canManage}
                  sectionId={`${sectionIdPrefix}${provider ? `connect-${provider}` : 'add-custom'}`}
                  renderConnect={renderConnect(provider)}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {searchMatchedConnected
                ? `Already connected above for "${providerSearch.trim()}".`
                : `No providers match "${providerSearch.trim()}".`}
            </p>
          )}
        </CardContent>
      </Card>
    </section>
  );
};

type TenantTab = 'tenant' | 'member';

const tabForHash = (hash: string): TenantTab | null => {
  if (hash.startsWith('member-')) return 'member';
  if (hash) return 'tenant';
  return null;
};

export const IntegrationsPage = ({
  connectFlows = {},
  providerFitsOwner = everyProviderFitsEveryOwner,
  actions,
  onOpenIntegration,
  onOpenProject,
  integrationsPath = '/settings/integrations',
}: IntegrationsPageProps) => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const tenant = context.space ?? context.organization;
  const hasMembership = useHasTenantMembership(context);
  const { hash } = useLocation();
  const [selectedTab, setSelectedTab] = useState<TenantTab>(() => tabForHash(hash) ?? 'tenant');
  useEffect(() => {
    const hashTab = tabForHash(hash);
    if (hashTab) setSelectedTab(hashTab);
  }, [hash]);

  const activeTab: TenantTab = hasMembership ? selectedTab : 'tenant';
  const handleOpenProject = (projectId: string) => {
    if (onOpenProject) {
      onOpenProject(projectId);
      return;
    }
    navigateKeepingSearchParams(`/projects/${projectId}/integrations`, 'context');
  };

  const renderOwnerSections = () => {
    if (!tenant)
      return (
        <IntegrationOwnerSection
          context={context}
          connectFlows={connectFlows}
          providerFitsOwner={providerFitsOwner}
          onOpenIntegration={onOpenIntegration}
          onOpenProject={handleOpenProject}
          integrationsPath={integrationsPath}
          sectionKey="user"
        />
      );
    if (hasMembership)
      return (
        <div className="space-y-4">
          <Tabs
            tabs={[
              { id: 'tenant', label: `${tenant.name}'s integrations` },
              { id: 'member', label: `Yours in ${tenant.name}` },
            ]}
            activeTab={activeTab}
            onTabChange={(tabId) => setSelectedTab(tabId as TenantTab)}
          />
          <div role="tabpanel" aria-labelledby={tabElementId(activeTab)}>
            {activeTab === 'member' ? (
              <IntegrationOwnerSection
                key="member"
                context={context}
                ownership={{ ownedByMyMembership: true }}
                connectFlows={connectFlows}
                providerFitsOwner={providerFitsOwner}
                onOpenIntegration={onOpenIntegration}
                onOpenProject={handleOpenProject}
                integrationsPath={integrationsPath}
                sectionKey="member"
                description={`Services connected as you within ${tenant.name}. Only you and its owners see them.`}
              />
            ) : (
              <IntegrationOwnerSection
                key="tenant"
                context={context}
                connectFlows={connectFlows}
                providerFitsOwner={providerFitsOwner}
                onOpenIntegration={onOpenIntegration}
                onOpenProject={handleOpenProject}
                integrationsPath={integrationsPath}
                sectionKey="tenant"
                description={`Services connected for all of ${tenant.name}.`}
              />
            )}
          </div>
        </div>
      );
    return (
      <IntegrationOwnerSection
        context={context}
        connectFlows={connectFlows}
        providerFitsOwner={providerFitsOwner}
        onOpenIntegration={onOpenIntegration}
        onOpenProject={handleOpenProject}
        integrationsPath={integrationsPath}
        sectionKey="tenant"
        title={`${tenant.name}'s integrations`}
        description={`Services connected for all of ${tenant.name}.`}
      />
    );
  };

  return (
    <Page
      title="Integrations"
      description="Connect the services this workspace works with"
      actions={actions}
    >
      {renderOwnerSections()}
    </Page>
  );
};
