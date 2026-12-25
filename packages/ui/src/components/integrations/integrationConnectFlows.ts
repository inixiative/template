/**
 * @atlas
 * @kind types
 * @partOf primitive:ui
 * @uses none
 */
import type { IntegrationOwnerModel } from '@template/db';
import type { IntegrationProvider } from '@template/ui/lib/integrationProviders';
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import type { ReactNode } from 'react';

export type IntegrationConnectFlowProps = {
  context: AuthenticatedContext;
  ownership?: MyMembershipOwnership;
  onClose: () => void;
  onConnected: () => void;
};

export type IntegrationConnectFlow = (props: IntegrationConnectFlowProps) => ReactNode;

export type IntegrationConnectFlows = Partial<Record<IntegrationProvider, IntegrationConnectFlow>>;

export type ProviderFitsOwner = (
  provider: IntegrationProvider,
  ownerModel: IntegrationOwnerModel,
) => boolean;
