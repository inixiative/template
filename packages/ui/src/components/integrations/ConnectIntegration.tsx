/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { useQueryClient } from '@tanstack/react-query';
import { CreateIntegration } from '@template/ui/components/integrations/CreateIntegration';
import type { IntegrationConnectFlow } from '@template/ui/components/integrations/integrationConnectFlows';
import { useSectionOpen } from '@template/ui/hooks/useSectionHash';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { invalidateUnfinishedActiveFlow } from '@template/ui/lib/flows/invalidateUnfinishedActiveFlow';
import { integrationContextQueries } from '@template/ui/lib/integrationContextQueries';
import type { IntegrationProvider } from '@template/ui/lib/integrationProviders';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

type ConnectIntegrationProps = {
  context: AuthenticatedContext;
  ownerModel?: OwnerModel;
  provider: IntegrationProvider | null;
  connectFlow?: IntegrationConnectFlow;
  connectSectionId: string;
};

export const ConnectIntegration = ({
  context,
  ownerModel,
  provider,
  connectFlow: ConnectFlow,
  connectSectionId,
}: ConnectIntegrationProps) => {
  const queryClient = useQueryClient();
  const [, setConnectOpen] = useSectionOpen(connectSectionId);
  const handleClose = () => setConnectOpen(false);

  const handleConnected = () => {
    handleClose();
    void queryClient.invalidateQueries({
      queryKey: integrationContextQueries(context, { ownerModel }).readManyQueryKey(),
    });
    invalidateUnfinishedActiveFlow(queryClient);
  };

  if (!ConnectFlow)
    return (
      <CreateIntegration
        context={context}
        ownerModel={ownerModel}
        provider={provider}
        onClose={handleClose}
      />
    );

  return (
    <ConnectFlow
      context={context}
      ownerModel={ownerModel}
      onClose={handleClose}
      onConnected={handleConnected}
    />
  );
};
