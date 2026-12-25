/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { Button, type ButtonProps } from '@template/ui/components/primitives';
import { useSectionOpen } from '@template/ui/hooks/useSectionHash';
import {
  type IntegrationProvider,
  integrationProviderEntry,
} from '@template/ui/lib/integrationProviders';

type ConnectProviderButtonProps = {
  provider: IntegrationProvider | null;
  canConnect: boolean;
  connectSectionId: string;
  variant: ButtonProps['variant'];
};

export const ConnectProviderButton = ({
  provider,
  canConnect,
  connectSectionId,
  variant,
}: ConnectProviderButtonProps) => {
  const [, setConnectOpen] = useSectionOpen(connectSectionId);

  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      disabled={!canConnect}
      aria-label={provider ? `Connect ${integrationProviderEntry(provider).label}` : 'Add custom'}
      onClick={() => setConnectOpen(true)}
    >
      <Icon icon="lucide:plus" className="h-4 w-4" />
    </Button>
  );
};
