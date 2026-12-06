/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { providerAuthenticatesThroughIntegrationFamily } from '@inixiative/integrations/catalog/providerAuthenticatesThroughIntegrationFamily';
import { useQueryClient } from '@tanstack/react-query';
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
  Button,
  type Column,
  Page,
  SkeletonStatus,
  skeletonAttributes,
  Table,
  Tabs,
  tabElementId,
} from '@template/ui/components';
import { CreateIntegrationModal } from '@template/ui/components/settings/CreateIntegrationModal';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import {
  createOptimisticListTarget,
  useHasMembershipInTenant,
  useOptimisticMutation,
  useOwnerIntegrationFamilies,
  useOwnerIntegrations,
  useSectionOpen,
} from '@template/ui/hooks';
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
import { Fragment, type ReactNode, useEffect, useState } from 'react';

type Integration =
  | MeReadManyIntegrationsResponse['data'][number]
  | OrganizationReadManyIntegrationsResponse['data'][number]
  | SpaceReadManyIntegrationsResponse['data'][number];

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
};

const columns: Column<IntegrationProvider | null>[] = [
  { key: 'integration', label: 'Integration' },
  { key: 'status', label: 'Status' },
  { key: 'added', label: 'Added' },
  { key: 'actions', label: <span className="sr-only">Actions</span> },
];

const actionCellClassName = 'w-px whitespace-nowrap px-2 py-1 text-right';

type IntegrationProviderRowsProps = {
  provider: IntegrationProvider | null;
  integrations: Integration[];
  isLoading: boolean;
  isError: boolean;
  canConnect: boolean;
  canManage: boolean;
  hasIntegrationSettings: boolean;
  sectionId: string;
  renderConnect: (close: () => void) => ReactNode;
  onDelete: (integration: Integration) => void;
  onOpenIntegration?: (integration: Integration) => void;
};

const providerStatus = (integrationCount: number, enabled: boolean): ProviderStatus => {
  if (integrationCount > 0) return 'connected';
  if (enabled) return 'notConnected';
  return 'disabled';
};

const IntegrationProviderRows = ({
  provider,
  integrations,
  isLoading,
  isError,
  canConnect,
  canManage,
  hasIntegrationSettings,
  sectionId,
  renderConnect,
  onDelete,
  onOpenIntegration,
}: IntegrationProviderRowsProps) => {
  const [isConnectOpen, setConnectOpen] = useSectionOpen(sectionId);
  const [openSettingsIntegrationId, setOpenSettingsIntegrationId] = useState<string | null>(null);
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const enabled = canConnect && !isError;
  const { label, icon } = provider ? integrationProviders[provider] : customIntegration;
  const status = statusLabels[providerStatus(integrations.length, enabled)];
  const connectPanel = isConnectOpen && enabled && renderConnect(() => setConnectOpen(false));

  return (
    <>
      <tr className="bg-muted/20">
        <th scope="rowgroup" className="w-full max-w-0 px-4 py-1.5 text-left font-normal">
          <div className="flex h-7 items-center gap-2.5">
            <Icon icon={icon} className="h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0 truncate text-sm font-medium">{label}</span>
            {integrations.length > 0 ? (
              <span className="font-mono text-[11px] text-muted-foreground">
                {integrations.length}
                <span className="sr-only"> connected</span>
              </span>
            ) : null}
          </div>
        </th>
        <td className="px-4 py-1.5">
          {provider && !isError && (
            <span
              className="font-mono text-[11px] text-muted-foreground"
              {...skeletonAttributes(isLoading)}
            >
              {status}
            </span>
          )}
        </td>
        <td />
        <td className={actionCellClassName}>
          <Button
            variant="ghost"
            size="sm"
            disabled={!enabled}
            aria-label={provider ? `Connect ${label}` : 'Add custom'}
            onClick={() => setConnectOpen(true)}
          >
            <Icon icon="lucide:plus" className="h-4 w-4" />
          </Button>
        </td>
      </tr>
      {integrations.map((integration) => (
        <Fragment key={integration.id}>
          <tr data-testid="integration-row" className="transition-colors hover:bg-muted/40">
            <td className="w-full max-w-0 py-1 pl-11 pr-4">
              {onOpenIntegration ? (
                <button
                  type="button"
                  className="block max-w-full truncate text-sm hover:underline"
                  onClick={() => onOpenIntegration(integration)}
                >
                  {integration.name}
                </button>
              ) : (
                <span className="block truncate text-sm">{integration.name}</span>
              )}
            </td>
            <td />
            <td className="whitespace-nowrap px-4 py-1 font-mono text-[11px] text-muted-foreground">
              {new Date(integration.createdAt).toLocaleDateString()}
            </td>
            <td className={actionCellClassName}>
              {integration.integrationFamilyId ? (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Family settings for ${integration.name}`}
                  title="Family settings"
                  onClick={() =>
                    navigateKeepingSearchParams(
                      `/settings/integrations/families/${integration.integrationFamilyId}`,
                      'context',
                    )
                  }
                >
                  <Icon icon="lucide:network" className="h-4 w-4" />
                </Button>
              ) : null}
              {hasIntegrationSettings ? (
                <Button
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
              {canManage && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Delete ${integration.name}`}
                  onClick={() => onDelete(integration)}
                >
                  <Icon icon="lucide:trash-2" className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </td>
          </tr>
          {hasIntegrationSettings && openSettingsIntegrationId === integration.id ? (
            <tr>
              <td colSpan={columns.length} className="pb-3 pl-11 pr-4">
                <SettingTreeView
                  target={{
                    model: 'Integration',
                    id: integration.id,
                    record: integration as unknown as HydratedRecord,
                    integrationProvider: integration.provider ?? undefined,
                  }}
                  title={`${integration.name} settings`}
                />
              </td>
            </tr>
          ) : null}
        </Fragment>
      ))}
      {connectPanel ? (
        <tr>
          <td colSpan={columns.length} className="px-4 pb-3">
            {connectPanel}
          </td>
        </tr>
      ) : null}
    </>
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
}: IntegrationOwnerSectionProps) => {
  const queryClient = useQueryClient();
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
          <div className="flex items-center justify-between gap-3 rounded-md border p-3 text-sm">
            <span>
              {integrationProviders[provider].label} signs in through a {integrationFamilyName(key)}{' '}
              family. Set one up first.
            </span>
            <Button
              size="sm"
              onClick={() =>
                navigateKeepingSearchParams('/settings/integrations/families', 'context')
              }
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
  const providers = [
    ...fittingProviders.filter((provider) => integrationsOfProvider(provider).length > 0),
    ...fittingProviders.filter((provider) => integrationsOfProvider(provider).length === 0),
    null,
  ];

  const renderSectionHeading = () => {
    if (title)
      return (
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          {description ? (
            <span className="truncate text-xs text-muted-foreground">{description}</span>
          ) : null}
        </div>
      );
    if (description) return <p className="text-xs text-muted-foreground">{description}</p>;
    return null;
  };

  return (
    <section className="space-y-2" data-testid={`integrations-section-${sectionKey}`}>
      {renderSectionHeading()}
      <SkeletonStatus isLoading={ownerIntegrations.isLoading} />
      {ownerIntegrations.isError ? (
        <p role="alert" className="text-xs text-destructive">
          Integrations could not be loaded.
        </p>
      ) : null}
      <Table
        columns={columns}
        data={providers}
        keyExtractor={(provider) => provider ?? 'custom'}
        renderItemRows={(provider) => (
          <IntegrationProviderRows
            provider={provider}
            integrations={integrationsOfProvider(provider)}
            isLoading={ownerIntegrations.isLoading}
            isError={ownerIntegrations.isError}
            canConnect={provider ? canConnectProvider(provider) : canManage}
            canManage={canManage}
            hasIntegrationSettings={hasIntegrationSettings(provider)}
            sectionId={`${sectionIdPrefix}${provider ? `connect-${provider}` : 'add-custom'}`}
            renderConnect={renderConnect(provider)}
            onDelete={handleDelete}
            onOpenIntegration={onOpenIntegration}
          />
        )}
      />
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
  const tenant = context.space ?? context.organization;
  const hasMembership = useHasMembershipInTenant(context);
  const { hash } = useLocation();
  const [selectedTab, setSelectedTab] = useState<TenantTab>(() => tabForHash(hash) ?? 'tenant');
  useEffect(() => {
    const hashTab = tabForHash(hash);
    if (hashTab) setSelectedTab(hashTab);
  }, [hash]);

  const activeTab: TenantTab = hasMembership ? selectedTab : 'tenant';

  const renderOwnerSections = () => {
    if (!tenant)
      return (
        <IntegrationOwnerSection
          context={context}
          connectFlows={connectFlows}
          providerFitsOwner={providerFitsOwner}
          onOpenIntegration={onOpenIntegration}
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
