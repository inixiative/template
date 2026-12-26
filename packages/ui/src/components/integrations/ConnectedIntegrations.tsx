/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { settingResourceKindsOf, settingsIn } from '@template/shared/settings';
import { ConnectedProviderGroup } from '@template/ui/components/integrations/ConnectedProviderGroup';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@template/ui/components/primitives';
import { useLinkedProjects } from '@template/ui/hooks/useLinkedProjects';
import { OPTIMISTIC_LIST_ITEM_ID } from '@template/ui/hooks/useOptimisticMutation';
import type { IntegrationProvider } from '@template/ui/lib/integrationProviders';
import { useSettingCatalog } from '@template/ui/lib/masterData';
import type { OwnerIntegration } from '@template/ui/lib/ownerIntegrationsQueryOptions';
import { useState } from 'react';

type ConnectedIntegrationsProps = {
  providers: Array<IntegrationProvider | null>;
  integrations: OwnerIntegration[];
  canManage: boolean;
  canConnect: (provider: IntegrationProvider | null) => boolean;
  connectSectionIdOf: (provider: IntegrationProvider | null) => string;
  onDelete: (integration: OwnerIntegration) => void;
  onOpenIntegration?: (integration: OwnerIntegration) => void;
};

export const ConnectedIntegrations = ({
  providers,
  integrations,
  canManage,
  canConnect,
  connectSectionIdOf,
  onDelete,
  onOpenIntegration,
}: ConnectedIntegrationsProps) => {
  const { data: catalog } = useSettingCatalog();
  const [expandedByKey, setExpandedByKey] = useState<Record<string, boolean>>({});

  const groups = providers.map((provider) => {
    const key = provider ?? 'custom';
    const groupIntegrations = integrations.filter(
      (integration) => integration.provider === provider,
    );
    const isCollapsible = groupIntegrations.length > 2;
    return {
      key,
      provider,
      integrations: groupIntegrations,
      isCollapsible,
      isExpanded: !isCollapsible || (expandedByKey[key] ?? false),
    };
  });
  const linkedProjectsByIntegrationId = useLinkedProjects(
    groups
      .filter((group) => group.isExpanded)
      .flatMap((group) => group.integrations)
      .filter((integration) => integration.id !== OPTIMISTIC_LIST_ITEM_ID),
  );

  const hasSettings = (provider: IntegrationProvider | null) =>
    Boolean(
      catalog &&
        settingsIn(catalog.trees.Integration, settingResourceKindsOf('Integration', { provider }))
          .length,
    );

  if (!groups.length) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Connected integrations</CardTitle>
        <CardDescription>
          Your connected integrations. Expand a project count to open a linked project.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {groups.map(({ key, provider, isExpanded, ...group }) => (
            <ConnectedProviderGroup
              key={key}
              {...group}
              provider={provider}
              isExpanded={isExpanded}
              onToggleExpanded={() =>
                setExpandedByKey((current) => ({ ...current, [key]: !isExpanded }))
              }
              linkedProjectsByIntegrationId={linkedProjectsByIntegrationId}
              canConnect={canConnect(provider)}
              canManage={canManage}
              hasSettings={hasSettings(provider)}
              connectSectionId={connectSectionIdOf(provider)}
              onDelete={onDelete}
              onOpenIntegration={onOpenIntegration}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
};
