/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */

import { Icon } from '@iconify/react';
import type { HydratedRecord } from '@template/db';
import { Confirmation } from '@template/ui/components/confirmation/Confirmation';
import { LinkedProjects } from '@template/ui/components/integrations/LinkedProjects';
import { Button, ListRow } from '@template/ui/components/primitives';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import type { LinkedProjectsSummary } from '@template/ui/hooks/useLinkedProjects';
import { OPTIMISTIC_LIST_ITEM_ID } from '@template/ui/hooks/useOptimisticMutation';
import { formatLocalDate } from '@template/ui/lib/formatLocalDate';
import type { OwnerIntegration } from '@template/ui/lib/ownerIntegrationsQueryOptions';
import { useAppStore } from '@template/ui/store';

type ConnectedIntegrationRowProps = {
  integration: OwnerIntegration;
  linkedProjects?: LinkedProjectsSummary;
  hasSettings: boolean;
  canManage: boolean;
  isProjectsOpen: boolean;
  isSettingsOpen: boolean;
  onToggleProjects: () => void;
  onToggleSettings: () => void;
  onDelete: () => void;
  onOpen?: () => void;
};

export const ConnectedIntegrationRow = ({
  integration,
  linkedProjects,
  hasSettings,
  canManage,
  isProjectsOpen,
  isSettingsOpen,
  onToggleProjects,
  onToggleSettings,
  onDelete,
  onOpen,
}: ConnectedIntegrationRowProps) => {
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const { id, name, provider, integrationFamilyId } = integration;
  const isOptimistic = id === OPTIMISTIC_LIST_ITEM_ID;

  return (
    <ListRow
      testId="integration-row"
      name={
        onOpen && !isOptimistic ? (
          <button
            type="button"
            className="block max-w-full truncate text-left hover:underline"
            onClick={onOpen}
          >
            {name}
          </button>
        ) : (
          name
        )
      }
      badges={
        linkedProjects ? (
          <button
            type="button"
            aria-expanded={isProjectsOpen}
            onClick={onToggleProjects}
            className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <span>
              {linkedProjects.total} {linkedProjects.total === 1 ? 'project' : 'projects'}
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
            {isOptimistic ? 'Saving…' : formatLocalDate(integration.createdAt)}
          </span>
          {integrationFamilyId && !isOptimistic ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Family settings for ${name}`}
              title="Family settings"
              onClick={() =>
                navigateKeepingSearchParams(
                  `/settings/integrations/families/${integrationFamilyId}`,
                  'context',
                )
              }
            >
              <Icon icon="lucide:network" className="h-4 w-4" />
            </Button>
          ) : null}
          {hasSettings && !isOptimistic ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Settings for ${name}`}
              onClick={onToggleSettings}
            >
              <Icon icon="lucide:settings" className="h-4 w-4" />
            </Button>
          ) : null}
          {canManage && !isOptimistic ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Delete ${name}`}
              onClick={onDelete}
              confirmation={
                <Confirmation
                  title={`Delete ${name}?`}
                  description="Every project connected to it is disconnected."
                  confirmLabel="Delete integration"
                  variant="destructive"
                />
              }
            >
              <Icon icon="lucide:trash-2" className="h-4 w-4 text-destructive" />
            </Button>
          ) : null}
        </div>
      }
      details={
        isProjectsOpen || isSettingsOpen ? (
          <div className="space-y-3">
            {isProjectsOpen && linkedProjects ? <LinkedProjects {...linkedProjects} /> : null}
            {isSettingsOpen ? (
              <div className="mt-3 border-t pt-3">
                <SettingTreeView
                  target={{
                    model: 'Integration',
                    id,
                    record: integration as unknown as HydratedRecord,
                    integrationProvider: provider ?? undefined,
                  }}
                  title={`${name} settings`}
                />
              </div>
            ) : null}
          </div>
        ) : null
      }
    />
  );
};
