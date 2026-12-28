/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:authz
 */
import { useLocation } from '@tanstack/react-router';
import { AvailableIntegrations } from '@template/ui/components/integrations/AvailableIntegrations';
import { ConnectedIntegrations } from '@template/ui/components/integrations/ConnectedIntegrations';
import { ConnectIntegration } from '@template/ui/components/integrations/ConnectIntegration';
import type {
  IntegrationConnectFlows,
  ProviderFitsOwner,
} from '@template/ui/components/integrations/integrationConnectFlows';
import { useLoadedData } from '@template/ui/hooks/useLoadedData';
import {
  createOptimisticListTarget,
  useOptimisticMutation,
} from '@template/ui/hooks/useOptimisticMutation';
import {
  isMembershipOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { integrationContextQueries } from '@template/ui/lib/integrationContextQueries';
import {
  type IntegrationProvider,
  integrationProviders,
  integrationProviderValues,
} from '@template/ui/lib/integrationProviders';
import {
  type OwnerIntegration,
  ownerIntegrationsQueryOptions,
} from '@template/ui/lib/ownerIntegrationsQueryOptions';
import { tenantContextToPermissionCheckTarget } from '@template/ui/lib/tenantContextToPermissionCheckTarget';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { partition } from 'es-toolkit';

export type IntegrationOwnerSectionProps = {
  context: AuthenticatedContext;
  ownerModel?: OwnerModel;
  connectFlows: IntegrationConnectFlows;
  providerFitsOwner: ProviderFitsOwner;
  sectionKey: 'user' | 'tenant' | 'member';
  title?: string;
  description?: string;
  onOpenIntegration?: (integration: OwnerIntegration) => void;
};

export const IntegrationOwnerSection = ({
  context,
  ownerModel,
  connectFlows,
  providerFitsOwner,
  sectionKey,
  title,
  description,
  onOpenIntegration,
}: IntegrationOwnerSectionProps) => {
  const { hash } = useLocation();
  const permissions = useAppStore((state) => state.permissions);
  const integrationQueries = integrationContextQueries(context, { ownerModel });
  const integrationsQuery = ownerIntegrationsQueryOptions(integrationQueries);
  const integrations = useLoadedData(integrationsQuery) ?? [];
  const canManage =
    isMembershipOwnerModel(ownerModel) ||
    permissions.check(...tenantContextToPermissionCheckTarget(context), 'manage');

  const deleteMutation = useOptimisticMutation({
    mutationFn: integrationQueries.delete.mutationFn,
    targets: [
      createOptimisticListTarget<OwnerIntegration>({
        queryKey: integrationsQuery.queryKey,
        operation: 'delete',
      }),
    ],
  });

  const canConnect = (provider: IntegrationProvider | null) =>
    canManage &&
    (!provider || Boolean(connectFlows[provider]) || integrationProviders[provider].directConnect);

  const connectSectionIdOf = (provider: IntegrationProvider | null) =>
    `${sectionKey === 'member' ? 'member-' : ''}${provider ? `connect-${provider}` : 'add-custom'}`;

  const providers: Array<IntegrationProvider | null> = [
    ...integrationProviderValues.filter((provider) =>
      providerFitsOwner(provider, integrationQueries.owner.ownerModel),
    ),
    null,
  ];
  const [connectedProviders, availableProviders] = partition(providers, (provider) =>
    integrations.some((integration) => integration.provider === provider),
  );
  const openProvider = providers.find(
    (provider) => hash === connectSectionIdOf(provider) && canConnect(provider),
  );

  return (
    <section className="space-y-6" data-testid={`integrations-section-${sectionKey}`}>
      {title || description ? (
        <div className="space-y-0.5">
          {title ? <h2 className="text-sm font-semibold">{title}</h2> : null}
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
      ) : null}

      {openProvider !== undefined ? (
        <ConnectIntegration
          key={hash}
          context={context}
          ownerModel={ownerModel}
          provider={openProvider}
          connectFlow={openProvider ? connectFlows[openProvider] : undefined}
          connectSectionId={connectSectionIdOf(openProvider)}
        />
      ) : null}

      <ConnectedIntegrations
        providers={connectedProviders}
        integrations={integrations}
        canManage={canManage}
        canConnect={canConnect}
        connectSectionIdOf={connectSectionIdOf}
        onDelete={({ id }) => deleteMutation.mutate({ path: { id } })}
        onOpenIntegration={onOpenIntegration}
      />
      <AvailableIntegrations
        integrationsQuery={integrationsQuery}
        providers={availableProviders}
        connectedProviders={connectedProviders}
        canConnect={canConnect}
        connectSectionIdOf={connectSectionIdOf}
      />
    </section>
  );
};
