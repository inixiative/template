/**
 * @atlas
 * @kind component
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk
 */
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  billingAccountCreatePortalSession,
  billingAccountCreateSetupSession,
  billingAccountDelete,
  billingAccountUpdate,
} from '@template/sdk';
import { BillingAccountStatusBadge } from '@template/ui/components/billing/BillingAccountStatusBadge';
import { Badge, Button, ListRow, Select } from '@template/ui/components/primitives';
import type { OwnerBillingAccount } from '@template/ui/hooks/useOwnerBillingAccounts';
import { apiMutation } from '@template/ui/lib/apiMutation';

const sharingOptions = [
  { value: 'inherit', label: 'Inherit sharing' },
  { value: 'on', label: 'Shared with members' },
  { value: 'off', label: 'Private' },
] as const;

const statusesWithoutSubscription: OwnerBillingAccount['status'][] = ['incomplete', 'canceled'];

export type BillingAccountRowProps = {
  billingAccount: OwnerBillingAccount;
  billingAccountsQueryKey: QueryKey;
  returnUrl: string;
  canManage: boolean;
};

export const BillingAccountRow = ({
  billingAccount,
  billingAccountsQueryKey,
  returnUrl,
  canManage,
}: BillingAccountRowProps) => {
  const queryClient = useQueryClient();
  const refreshBillingAccounts = () =>
    queryClient.invalidateQueries({ queryKey: billingAccountsQueryKey });
  const path = { id: billingAccount.id };
  const hasSharing =
    billingAccount.ownerModel === 'Organization' || billingAccount.ownerModel === 'Space';
  const needsSetup = statusesWithoutSubscription.includes(billingAccount.status);
  const { paymentMethodBrand, paymentMethodLast4 } = billingAccount;

  const updateMutation = useMutation({
    mutationFn: apiMutation((opts: Parameters<typeof billingAccountUpdate>[0]) =>
      billingAccountUpdate({ ...opts, throwOnError: true }),
    ),
    onSuccess: refreshBillingAccounts,
  });
  const deleteMutation = useMutation({
    mutationFn: apiMutation((opts: Parameters<typeof billingAccountDelete>[0]) =>
      billingAccountDelete({ ...opts, throwOnError: true }),
    ),
    onSuccess: refreshBillingAccounts,
  });
  const openBillingPageMutation = useMutation({
    mutationFn: async () => {
      if (needsSetup)
        return apiMutation(billingAccountCreateSetupSession<true>)({
          path,
          body: { successUrl: returnUrl, returnUrl },
          throwOnError: true,
        });
      return apiMutation(billingAccountCreatePortalSession<true>)({
        path,
        body: { returnUrl },
        throwOnError: true,
      });
    },
    onSuccess: ({ data }) => window.location.assign(data.url),
  });
  const isChanging = updateMutation.isPending || deleteMutation.isPending;

  return (
    <ListRow
      name={billingAccount.name}
      badges={
        <>
          {billingAccount.isDefault ? <Badge variant="outline">Default</Badge> : null}
          {hasSharing && billingAccount.isShared ? <Badge variant="secondary">Shared</Badge> : null}
          <BillingAccountStatusBadge status={billingAccount.status} />
        </>
      }
      secondary={
        paymentMethodBrand && paymentMethodLast4
          ? `${billingAccount.billingEmail} · ${paymentMethodBrand} •••• ${paymentMethodLast4}`
          : billingAccount.billingEmail
      }
      actions={
        canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            {hasSharing ? (
              <Select
                aria-label={`Sharing for ${billingAccount.name}`}
                className="h-8 w-auto text-xs"
                options={sharingOptions}
                value={billingAccount.sharing}
                disabled={isChanging}
                onChange={(sharing) => updateMutation.mutate({ path, body: { sharing } })}
              />
            ) : null}
            <Button
              size="sm"
              variant={needsSetup ? 'default' : 'outline'}
              disabled={openBillingPageMutation.isPending}
              onClick={() => openBillingPageMutation.mutate()}
            >
              {needsSetup ? 'Add payment method' : 'Manage billing'}
            </Button>
            {billingAccount.isDefault ? null : (
              <Button
                size="sm"
                variant="outline"
                disabled={isChanging}
                onClick={() => updateMutation.mutate({ path, body: { isDefault: true } })}
              >
                Make default
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Delete ${billingAccount.name}`}
              disabled={isChanging}
              onClick={() => deleteMutation.mutate({ path })}
            >
              Delete
            </Button>
          </div>
        ) : null
      }
    />
  );
};
