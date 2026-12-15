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
import type {
  MeCreateIntegrationData,
  MeReadManyIntegrationsResponse,
  OrganizationReadManyIntegrationsResponse,
  SpaceReadManyIntegrationsResponse,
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
  ListRow,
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
  OPTIMISTIC_LIST_ITEM_ID,
  useHasTenantMembership,
  useOptimisticMutation,
  useOwnerIntegrationFamilies,
  useOwnerIntegrations,
  useSectionOpen,
} from '@template/ui/hooks';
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
import { integrationReadManyProjectIntegrationsQueryOptions } from '@template/ui/lib/projectContextQueries';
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

type LinkedProjectsSummary = {
  projects: LinkedProject[];
  total: number;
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
const memberOwnership: MyMembershipOwnership = { ownedByMyMembership: true };

export type IntegrationsPageProps = {
  connectFlows?: IntegrationConnectFlows;
  providerFitsOwner?: ProviderFitsOwner;
  actions?: ReactNode;
  onOpenIntegration?: (integration: Integration) => void;
};

const providerMeta = (provider: IntegrationProvider | null) =>
  provider ? integrationProviders[provider] : customIntegration;

type ConnectedProviderGroupProps = {
  provider: IntegrationProvider | null;
  integrations: Integration[];
  linkedProjectsByIntegrationId: ReadonlyMap<string, LinkedProjectsSummary>;
  isCollapsible: boolean;
  isGroupExpanded: boolean;
  onToggleGroupExpanded: () => void;
  isError: boolean;
  canConnect: boolean;
  canManage: boolean;
  hasIntegrationSettings: boolean;
  sectionId: string;
  renderConnect: (close: () => void) => ReactNode;
  onDelete: (integration: Integration) => void;
  onOpenIntegration?: (integration: Integration) => void;
  onOpenFamilySettings: (integrationFamilyId: string) => void;
  onOpenProjectIntegrations: (projectId: string) => void;
};

const ConnectedProviderGroup = ({
  provider,
  integrations,
  linkedProjectsByIntegrationId,
  isCollapsible,
  isGroupExpanded,
  onToggleGroupExpanded,
  isError,
  canConnect,
  canManage,
  hasIntegrationSettings,
  sectionId,
  renderConnect,
  onDelete,
  onOpenIntegration,
  onOpenFamilySettings,
  onOpenProjectIntegrations,
}: ConnectedProviderGroupProps) => {
  const [isConnectOpen, setConnectOpen] = useSectionOpen(sectionId);
  const [openSettingsIntegrationId, setOpenSettingsIntegrationId] = useState<string | null>(null);
  const [openProjectsIntegrationId, setOpenProjectsIntegrationId] = useState<string | null>(null);

  const enabled = canConnect && !isError;
  const { label, icon } = providerMeta(provider);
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
            <span className="font-mono text-[11px] text-muted-foreground">Connected</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isCollapsible ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={isGroupExpanded}
              onClick={onToggleGroupExpanded}
            >
              <Icon
                icon={isGroupExpanded ? 'lucide:chevron-up' : 'lucide:chevron-down'}
                className="mr-1 h-4 w-4"
              />
              {isGroupExpanded ? 'Hide' : `Show ${integrations.length}`}
            </Button>
          ) : null}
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
        </div>
      </div>

      {isGroupExpanded ? (
        <ul className="divide-y">
          {integrations.map((integration) => {
            const isOptimistic = integration.id === OPTIMISTIC_LIST_ITEM_ID;
            const linkedSummary = linkedProjectsByIntegrationId.get(integration.id);
            const linkedProjects = linkedSummary?.projects ?? [];
            const linkedTotal = linkedSummary?.total ?? 0;
            const isProjectsOpen = !isOptimistic && openProjectsIntegrationId === integration.id;
            const isSettingsOpen =
              !isOptimistic &&
              hasIntegrationSettings &&
              openSettingsIntegrationId === integration.id;
            const createdLabel = isOptimistic
              ? 'Saving…'
              : new Date(integration.createdAt).toLocaleDateString();

            const details =
              isProjectsOpen || isSettingsOpen ? (
                <div className="space-y-3">
                  {isProjectsOpen && linkedProjects.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t pt-2.5">
                      <span className="mr-1 text-xs text-muted-foreground">Linked projects:</span>
                      {linkedProjects.map((linkedProject) => (
                        <button
                          key={linkedProject.projectIntegrationId}
                          type="button"
                          onClick={() => onOpenProjectIntegrations(linkedProject.projectId)}
                          className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                        >
                          <Icon
                            icon="lucide:folder-git-2"
                            className="h-3 w-3 text-muted-foreground"
                          />
                          {linkedProject.projectName}
                        </button>
                      ))}
                      {linkedTotal > linkedProjects.length ? (
                        <span className="text-xs text-muted-foreground">
                          Showing first {linkedProjects.length} of {linkedTotal}
                        </span>
                      ) : null}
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
              ) : null;

            return (
              <ListRow
                key={integration.id}
                testId="integration-row"
                name={
                  onOpenIntegration && !isOptimistic ? (
                    <button
                      type="button"
                      className="block max-w-full truncate text-left hover:underline"
                      onClick={() => onOpenIntegration(integration)}
                    >
                      {integration.name}
                    </button>
                  ) : (
                    integration.name
                  )
                }
                badges={
                  linkedTotal > 0 ? (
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
                        {linkedTotal} {linkedTotal === 1 ? 'project' : 'projects'}
                      </span>
                      <Icon
                        icon={isProjectsOpen ? 'lucide:chevron-up' : 'lucide:chevron-down'}
                        className="h-3 w-3"
                        aria-hidden
                      />
                    </button>
                  ) : null
                }
                actions={
                  <div className="flex items-center gap-1">
                    <span className="mr-1 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                      {createdLabel}
                    </span>
                    {integration.integrationFamilyId && !isOptimistic ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Family settings for ${integration.name}`}
                        title="Family settings"
                        onClick={() => onOpenFamilySettings(integration.integrationFamilyId!)}
                      >
                        <Icon icon="lucide:network" className="h-4 w-4" />
                      </Button>
                    ) : null}
                    {hasIntegrationSettings && !isOptimistic ? (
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
                    {canManage && !isOptimistic ? (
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
                }
                details={details}
              />
            );
          })}
        </ul>
      ) : null}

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
  const enabled = canConnect && !isError;
  const { label, icon } = providerMeta(provider);
  const status = enabled ? 'Not connected' : 'Disabled';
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
  onOpenFamilySettings: (integrationFamilyId: string) => void;
  onOpenFamiliesList: () => void;
  onOpenProjectIntegrations: (projectId: string) => void;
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
  onOpenFamilySettings,
  onOpenFamiliesList,
  onOpenProjectIntegrations,
}: IntegrationOwnerSectionProps) => {
  const queryClient = useQueryClient();
  const { hash } = useLocation();
  const [providerSearch, setProviderSearch] = useState('');
  const [expandedGroupOverrides, setExpandedGroupOverrides] = useState<Record<string, boolean>>({});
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
  const sectionIdFor = (provider: IntegrationProvider | null) =>
    `${sectionIdPrefix}${provider ? `connect-${provider}` : 'add-custom'}`;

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
            <Button type="button" size="sm" onClick={onOpenFamiliesList}>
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
  const isProviderExpanded = (provider: IntegrationProvider | null, count: number) => {
    const key = provider ?? 'custom';
    const isCollapsible = count > 2;
    return !isCollapsible || (expandedGroupOverrides[key] ?? false);
  };
  const visiblePersistedIntegrations = useMemo(
    () =>
      connectedProviders.flatMap((provider) => {
        const groupIntegrations = integrationsOfProvider(provider);
        if (!isProviderExpanded(provider, groupIntegrations.length)) return [];
        return groupIntegrations.filter(
          (integration) => integration.id !== OPTIMISTIC_LIST_ITEM_ID,
        );
      }),
    [connectedProviders, ownerIntegrations.integrations, expandedGroupOverrides],
  );
  const linkedProjectQueries = useMemo(
    () =>
      visiblePersistedIntegrations.map((integration) => ({
        ...integrationReadManyProjectIntegrationsQueryOptions(integration.id),
        retry: false,
        throwOnError: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        meta: { skipErrorToast: true },
      })),
    [visiblePersistedIntegrations],
  );
  usePrefetchBatchQueries(linkedProjectQueries);
  const linkedProjectsByIntegrationId = useQueries({
    queries: linkedProjectQueries,
    combine: (results) => {
      const map = new Map<string, LinkedProjectsSummary>();
      visiblePersistedIntegrations.forEach((integration, index) => {
        const response = results[index]?.data;
        const rows = response?.data ?? [];
        if (!rows.length) return;
        const total = response?.pagination?.total ?? rows.length;
        map.set(integration.id, {
          total: Math.max(total, rows.length),
          projects: rows.map((row) => ({
            projectIntegrationId: row.id,
            projectId: row.projectId,
            projectName: row.project?.name ?? row.projectId,
          })),
        });
      });
      return map;
    },
  });
  const trimmedProviderSearch = providerSearch.trim();
  const normalizedProviderSearch = trimmedProviderSearch.toLowerCase();
  const matchesSearch = (provider: IntegrationProvider | null) =>
    !normalizedProviderSearch ||
    providerMeta(provider).label.toLowerCase().includes(normalizedProviderSearch);
  const filteredAvailableProviders = availableProviders.filter(
    (provider) => matchesSearch(provider) || hash === sectionIdFor(provider),
  );
  const hasMatchingConnectedProvider =
    normalizedProviderSearch !== '' &&
    connectedProviders.some((provider) => matchesSearch(provider));
  const showProviderSearch = availableProviders.length > 4 || providerSearch !== '';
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
              Your connected integrations. Expand a project count to open a linked project.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {connectedProviders.map((provider) => {
              const groupKey = provider ?? 'custom';
              const groupIntegrations = integrationsOfProvider(provider);
              const isCollapsible = groupIntegrations.length > 2;
              const isGroupExpanded = isProviderExpanded(provider, groupIntegrations.length);
              return (
                <ConnectedProviderGroup
                  key={groupKey}
                  provider={provider}
                  integrations={groupIntegrations}
                  linkedProjectsByIntegrationId={linkedProjectsByIntegrationId}
                  isCollapsible={isCollapsible}
                  isGroupExpanded={isGroupExpanded}
                  onToggleGroupExpanded={() =>
                    setExpandedGroupOverrides((current) => ({
                      ...current,
                      [groupKey]: !isGroupExpanded,
                    }))
                  }
                  isError={ownerIntegrations.isError}
                  canConnect={provider ? canConnectProvider(provider) : canManage}
                  canManage={canManage}
                  hasIntegrationSettings={hasIntegrationSettings(provider)}
                  sectionId={sectionIdFor(provider)}
                  renderConnect={renderConnect(provider)}
                  onDelete={handleDelete}
                  onOpenIntegration={onOpenIntegration}
                  onOpenFamilySettings={onOpenFamilySettings}
                  onOpenProjectIntegrations={onOpenProjectIntegrations}
                />
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      {availableProviders.length > 0 ? (
        <Card>
          <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1">
              <CardTitle>Available integrations</CardTitle>
              <CardDescription>Connect an integration or add a custom integration.</CardDescription>
            </div>
            {showProviderSearch ? (
              <div className="w-full sm:w-64">
                <Label htmlFor={providerSearchId} className="sr-only">
                  Search integrations
                </Label>
                <Input
                  id={providerSearchId}
                  type="search"
                  value={providerSearch}
                  onChange={(event) => setProviderSearch(event.target.value)}
                  placeholder="Search integrations…"
                />
              </div>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-3">
            {filteredAvailableProviders.length > 0 ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {filteredAvailableProviders.map((provider) => (
                  <AvailableProviderTile
                    key={provider ?? 'custom'}
                    provider={provider}
                    isLoading={ownerIntegrations.isLoading}
                    isError={ownerIntegrations.isError}
                    canConnect={provider ? canConnectProvider(provider) : canManage}
                    sectionId={sectionIdFor(provider)}
                    renderConnect={renderConnect(provider)}
                  />
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {hasMatchingConnectedProvider
                  ? `Already connected above for "${trimmedProviderSearch}".`
                  : `No integrations match "${trimmedProviderSearch}".`}
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}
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
  const handleOpenFamiliesList = () =>
    navigateKeepingSearchParams('/settings/integrations/families', 'context');
  const handleOpenFamilySettings = (integrationFamilyId: string) =>
    navigateKeepingSearchParams(
      `/settings/integrations/families/${integrationFamilyId}`,
      'context',
    );
  const handleOpenProjectIntegrations = (projectId: string) =>
    navigateKeepingSearchParams(`/projects/${projectId}/integrations`, 'context');

  const renderOwnerSections = () => {
    const scopeKey = tenant ? tenant.id : 'user';
    const isMemberTab = Boolean(tenant && hasMembership && activeTab === 'member');
    let sectionKey = 'user';
    if (tenant) sectionKey = isMemberTab ? 'member' : 'tenant';
    const title = tenant && !hasMembership ? `${tenant.name}'s integrations` : undefined;
    let description: string | undefined;
    if (tenant) {
      description = isMemberTab
        ? `Services connected as you within ${tenant.name}. Only you and its owners see them.`
        : `Services connected for all of ${tenant.name}.`;
    }

    const section = (
      <IntegrationOwnerSection
        key={`${sectionKey}-${scopeKey}`}
        context={context}
        ownership={isMemberTab ? memberOwnership : undefined}
        connectFlows={connectFlows}
        providerFitsOwner={providerFitsOwner}
        onOpenIntegration={onOpenIntegration}
        onOpenFamilySettings={handleOpenFamilySettings}
        onOpenFamiliesList={handleOpenFamiliesList}
        onOpenProjectIntegrations={handleOpenProjectIntegrations}
        sectionKey={sectionKey}
        title={title}
        description={description}
      />
    );

    if (!tenant || !hasMembership) return section;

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
          {section}
        </div>
      </div>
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
