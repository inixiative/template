/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { Button } from '@template/ui/components/primitives';
import { useSectionOpen } from '@template/ui/hooks/useSectionHash';
import {
  type IntegrationProvider,
  integrationProviderEntry,
} from '@template/ui/lib/integrationProviders';

type AvailableProviderTileProps = {
  provider: IntegrationProvider | null;
  canConnect: boolean;
  connectSectionId: string;
};

export const AvailableProviderTile = ({
  provider,
  canConnect,
  connectSectionId,
}: AvailableProviderTileProps) => {
  const [, setConnectOpen] = useSectionOpen(connectSectionId);
  const { label, icon } = integrationProviderEntry(provider);

  return (
    <div
      data-key={provider ?? 'custom'}
      className="flex items-center gap-2.5 rounded-lg border bg-card/40 p-3 transition-colors hover:bg-muted/25"
    >
      <dt className="flex min-w-0 items-center gap-2.5 text-sm font-medium">
        <Icon icon={icon} className="h-4 w-4 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
      </dt>
      {provider ? (
        <dd className="shrink-0 font-mono text-[11px] text-muted-foreground">
          {canConnect ? 'Not connected' : 'Disabled'}
        </dd>
      ) : null}
      <dd className="ml-auto shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canConnect}
          aria-label={provider ? `Connect ${label}` : 'Add custom'}
          onClick={() => setConnectOpen(true)}
        >
          <Icon icon="lucide:plus" className="h-4 w-4" />
        </Button>
      </dd>
    </div>
  );
};
