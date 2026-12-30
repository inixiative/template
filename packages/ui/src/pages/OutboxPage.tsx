/**
 * @atlas
 * @kind page
 * @partOf feature:email
 * @uses primitive:sdk, primitive:ui, primitive:authz
 */
import { pseudoRecord } from '@template/db/utils/pseudoRecord';
import {
  Card,
  CommunicationLogTable,
  EmptyState,
  Page,
  TenantOwnerTabs,
} from '@template/ui/components';
import { useHasTenantMembership } from '@template/ui/hooks';
import {
  authenticatedContextToMembershipOwnerModel,
  authenticatedContextToOwnerColumns,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { communicationLogQueries } from '@template/ui/lib/email/communicationLogQueries';
import { hydrateAndCheckPermission } from '@template/ui/lib/hydrateAndCheckPermission';
import { isAuthenticatedTenantContext, tenantContextToKey } from '@template/ui/lib/tenantContext';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useMemo } from 'react';

const OutboxSection = ({
  context,
  ownerModel,
}: {
  context: AuthenticatedContext;
  ownerModel?: OwnerModel;
}) => {
  const queries = useMemo(
    () => communicationLogQueries(context, { ownerModel }),
    [context, ownerModel],
  );
  return <CommunicationLogTable queries={queries} />;
};

const OutboxWorkspace = ({ context }: { context: AuthenticatedContext }) => {
  const auth = useAppStore((state) => state.auth);
  const permissions = useAppStore((state) => state.permissions);
  const tenant = context.space ?? context.organization;
  const hasMembership = useHasTenantMembership(context);
  const membershipOwnerModel = authenticatedContextToMembershipOwnerModel(context) ?? undefined;
  const canReadTenant = useMemo(
    () =>
      hydrateAndCheckPermission(
        permissions,
        'communicationLog',
        pseudoRecord(
          'CommunicationLog',
          authenticatedContextToOwnerColumns(context, auth.user?.id ?? null),
        ),
        'read',
        auth,
        context,
      ),
    [permissions, context, auth],
  );

  if (!tenant) {
    return <OutboxSection context={context} />;
  }

  if (!canReadTenant) {
    if (hasMembership && membershipOwnerModel) {
      return <OutboxSection context={context} ownerModel={membershipOwnerModel} />;
    }
    return (
      <Card>
        <EmptyState
          icon="lucide:mail"
          title="Outbox unavailable"
          description={`You need operator access in ${tenant.name} to view its outbound messages.`}
        />
      </Card>
    );
  }

  return (
    <TenantOwnerTabs
      tenantLabel={`${tenant.name}'s outbox`}
      memberLabel={`Yours in ${tenant.name}`}
      hasMembership={hasMembership}
      renderTenant={() => <OutboxSection key={`${tenant.id}:tenant`} context={context} />}
      renderMember={() => (
        <OutboxSection
          key={`${tenant.id}:member`}
          context={context}
          ownerModel={membershipOwnerModel}
        />
      )}
    />
  );
};

export const OutboxPage = () => {
  const context = useAppStore((state) => state.tenant.context);
  const authUserId = useAppStore((state) => state.auth.user?.id ?? null);

  if (!isAuthenticatedTenantContext(context, authUserId)) {
    return (
      <Page title="Outbox">
        <Card>
          <EmptyState
            icon="lucide:mail"
            title="Select a workspace"
            description="Sign in to view outbound messages."
          />
        </Card>
      </Page>
    );
  }

  return (
    <Page
      title="Outbox"
      description="Outbound messages sent from this workspace, newest first, with delivery status and filters."
    >
      <OutboxWorkspace key={tenantContextToKey(context, authUserId)} context={context} />
    </Page>
  );
};
