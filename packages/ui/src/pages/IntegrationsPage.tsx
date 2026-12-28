/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses none
 */
import { useLocation } from '@tanstack/react-router';
import {
  IntegrationOwnerSection,
  type IntegrationOwnerSectionProps,
  Page,
  type TenantOwnerTab,
  TenantOwnerTabs,
} from '@template/ui/components';
import { useHasTenantMembership } from '@template/ui/hooks';
import { authenticatedContextToMembershipOwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import type { ReactNode } from 'react';

const everyProviderFitsEveryOwner = () => true;

export type IntegrationsPageProps = Partial<
  Pick<IntegrationOwnerSectionProps, 'connectFlows' | 'providerFitsOwner' | 'onOpenIntegration'>
> & { actions?: ReactNode };

const hashToTab = (hash: string): TenantOwnerTab | null => {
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
  const hasMembership = useHasTenantMembership(context);
  const membershipOwnerModel = authenticatedContextToMembershipOwnerModel(context) ?? undefined;
  const { hash } = useLocation();
  const sectionProps = { context, connectFlows, providerFitsOwner, onOpenIntegration };

  return (
    <Page
      title="Integrations"
      description="Connect the services this workspace works with"
      actions={actions}
    >
      {tenant ? (
        <TenantOwnerTabs
          tenantLabel={`${tenant.name}'s integrations`}
          memberLabel={`Yours in ${tenant.name}`}
          hasMembership={hasMembership}
          activeTabOverride={hashToTab(hash)}
          activeTabOverrideKey={hash}
          renderTenant={() => (
            <IntegrationOwnerSection
              key={tenant.id}
              {...sectionProps}
              sectionKey="tenant"
              title={hasMembership ? undefined : `${tenant.name}'s integrations`}
              description={`Services connected for all of ${tenant.name}.`}
            />
          )}
          renderMember={() => (
            <IntegrationOwnerSection
              key={tenant.id}
              {...sectionProps}
              ownerModel={membershipOwnerModel}
              sectionKey="member"
              description={`Services connected as you within ${tenant.name}. Only you and its owners see them.`}
            />
          )}
        />
      ) : (
        <IntegrationOwnerSection {...sectionProps} sectionKey="user" />
      )}
    </Page>
  );
};
