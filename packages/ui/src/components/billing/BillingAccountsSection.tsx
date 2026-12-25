/**
 * @atlas
 * @kind component
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { BillingAccountRow } from '@template/ui/components/billing/BillingAccountRow';
import { CreateBillingAccountForm } from '@template/ui/components/billing/CreateBillingAccountForm';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  List,
} from '@template/ui/components/primitives';
import { useOwnerBillingAccounts } from '@template/ui/hooks/useOwnerBillingAccounts';
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import { permissionCheckTargetForTenantContext } from '@template/ui/lib/permissionCheckTargetForTenantContext';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export type BillingAccountsSectionProps = {
  context: AuthenticatedContext;
  ownership?: MyMembershipOwnership;
  returnUrl: string;
  title?: string;
  description?: string;
};

export const BillingAccountsSection = ({
  context,
  ownership,
  returnUrl,
  title = 'Billing accounts',
  description = 'The payment methods that can pay here, and which one pays by default.',
}: BillingAccountsSectionProps) => {
  const permissions = useAppStore((state) => state.permissions);
  const owned = useOwnerBillingAccounts(context, Boolean(ownership?.ownedByMyMembership));
  const canManage =
    ownership?.ownedByMyMembership ||
    permissions.check(...permissionCheckTargetForTenantContext(context), 'manage');

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {owned.isError ? (
          <p role="alert" className="text-sm text-destructive">
            Billing accounts could not be loaded.
          </p>
        ) : (
          <List
            items={owned.billingAccounts}
            isLoading={owned.isLoading}
            emptyMessage="No billing accounts yet."
            renderItem={(billingAccount) => (
              <BillingAccountRow
                key={billingAccount.id}
                billingAccount={billingAccount}
                accountsQueryKey={owned.queryKey}
                returnUrl={returnUrl}
                canManage={canManage}
              />
            )}
          />
        )}
        {canManage ? (
          <CreateBillingAccountForm create={owned.create} queryKey={owned.queryKey} />
        ) : null}
      </CardContent>
    </Card>
  );
};
