/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { ConnectedIntegrationRow } from '@template/ui/components/integrations/ConnectedIntegrationRow';
import { Badge, Button } from '@template/ui/components/primitives';
import type { LinkedProjectsSummary } from '@template/ui/hooks/useLinkedProjects';
import { useSectionOpen } from '@template/ui/hooks/useSectionHash';
import {
  type IntegrationProvider,
  integrationProviderEntry,
} from '@template/ui/lib/integrationProviders';
import type { OwnerIntegration } from '@template/ui/lib/ownerIntegrationsQueryOptions';
import { useState } from 'react';

type ConnectedProviderGroupProps = {
  provider: IntegrationProvider | null;
  integrations: OwnerIntegration[];
  linkedProjectsByIntegrationId: ReadonlyMap<string, LinkedProjectsSummary>;
  isCollapsible: boolean;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  canConnect: boolean;
  canManage: boolean;
  hasSettings: boolean;
  connectSectionId: string;
  onDelete: (integration: OwnerIntegration) => void;
  onOpenIntegration?: (integration: OwnerIntegration) => void;
};

export const ConnectedProviderGroup = ({
  provider,
  integrations,
  linkedProjectsByIntegrationId,
  isCollapsible,
  isExpanded,
  onToggleExpanded,
  canConnect,
  canManage,
  hasSettings,
  connectSectionId,
  onDelete,
  onOpenIntegration,
}: ConnectedProviderGroupProps) => {
  const [, setConnectOpen] = useSectionOpen(connectSectionId);
  const [openProjectsId, setOpenProjectsId] = useState<string | null>(null);
  const [openSettingsId, setOpenSettingsId] = useState<string | null>(null);
  const { label, icon } = integrationProviderEntry(provider);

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
          {provider ? (
            <span className="font-mono text-[11px] text-muted-foreground">Connected</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isCollapsible ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={isExpanded}
              onClick={onToggleExpanded}
            >
              <Icon
                icon={isExpanded ? 'lucide:chevron-up' : 'lucide:chevron-down'}
                className="mr-1 h-4 w-4"
              />
              {isExpanded ? 'Hide' : `Show ${integrations.length}`}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!canConnect}
            aria-label={provider ? `Connect ${label}` : 'Add custom'}
            onClick={() => setConnectOpen(true)}
          >
            <Icon icon="lucide:plus" className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {isExpanded ? (
        <ul className="divide-y">
          {integrations.map((integration) => (
            <ConnectedIntegrationRow
              key={integration.id}
              integration={integration}
              linkedProjects={linkedProjectsByIntegrationId.get(integration.id)}
              hasSettings={hasSettings}
              canManage={canManage}
              isProjectsOpen={openProjectsId === integration.id}
              isSettingsOpen={openSettingsId === integration.id}
              onToggleProjects={() =>
                setOpenProjectsId((current) => (current === integration.id ? null : integration.id))
              }
              onToggleSettings={() =>
                setOpenSettingsId((current) => (current === integration.id ? null : integration.id))
              }
              onDelete={() => onDelete(integration)}
              onOpen={onOpenIntegration && (() => onOpenIntegration(integration))}
            />
          ))}
        </ul>
      ) : null}
    </div>
  );
};
