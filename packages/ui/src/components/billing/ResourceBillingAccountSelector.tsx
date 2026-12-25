/**
 * @atlas
 * @kind component
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { HydratedRecord } from '@template/db';
import {
  type BillingAccountResolveResponse,
  type BillingResourceCreateData,
  billingAccountResolve,
  billingAccountResolveQueryKey,
  billingResourceCreate,
  billingResourceDelete,
} from '@template/sdk';
import { BillingAccountStatusBadge } from '@template/ui/components/billing/BillingAccountStatusBadge';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Select,
  SkeletonStatus,
} from '@template/ui/components/primitives';
import type { OwnerBillingAccount } from '@template/ui/hooks/useOwnerBillingAccounts';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { hydrateSettingTargetForPermissions } from '@template/ui/lib/hydrateRecordForPermissions';
import { useAppStore } from '@template/ui/store';
import { lowerCase } from 'es-toolkit';
import { useState } from 'react';

type BillingResourceCreateBody = BillingResourceCreateData['body'];
type MembershipKeys = { organizationId: string; userId: string };

export type BillingAccountResource =
  | { resourceModel: 'Space'; record: { id: string; organizationId: string } }
  | { resourceModel: 'OrganizationUser'; record: { id: string } & MembershipKeys }
  | { resourceModel: 'SpaceUser'; record: { id: string; spaceId: string } & MembershipKeys }
  | { resourceModel: 'Project' | 'ProjectIntegration'; record: { id: string } };

export type ResourceBillingAccountSelectorProps = {
  resource: BillingAccountResource;
  availableAccounts: readonly Pick<OwnerBillingAccount, 'id' | 'name' | 'status'>[];
  title?: string;
};

const billingResourceKeysOf = ({
  resourceModel,
  record,
}: BillingAccountResource): Omit<BillingResourceCreateBody, 'billingAccountId'> => {
  switch (resourceModel) {
    case 'Space':
      return {
        resourceModel,
        resourceOrganizationId: record.organizationId,
        resourceSpaceId: record.id,
      };
    case 'OrganizationUser':
      return {
        resourceModel,
        resourceOrganizationId: record.organizationId,
        resourceUserId: record.userId,
      };
    case 'SpaceUser':
      return {
        resourceModel,
        resourceOrganizationId: record.organizationId,
        resourceSpaceId: record.spaceId,
        resourceUserId: record.userId,
      };
    case 'Project':
      return { resourceModel, resourceProjectId: record.id };
    case 'ProjectIntegration':
      return { resourceModel, resourceProjectIntegrationId: record.id };
  }
};

const describePayer = ({
  source,
  resolvedFromModel,
}: BillingAccountResolveResponse['data']): string => {
  if (!source || !resolvedFromModel) return 'No billing account pays for this yet.';
  if (source === 'billingResource')
    return `Paid by the account assigned to the ${lowerCase(resolvedFromModel)}.`;
  return `Paid by the default account of the ${lowerCase(resolvedFromModel)}.`;
};

export const ResourceBillingAccountSelector = ({
  resource,
  availableAccounts,
  title = 'Billing account',
}: ResourceBillingAccountSelectorProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const context = useAppStore((state) => state.tenant.context);
  const permissions = useAppStore((state) => state.permissions);
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const { resourceModel, record } = resource;

  const canManage = permissions.check(
    'billingResource',
    {
      resourceModel,
      [`resource${resourceModel}`]: hydrateSettingTargetForPermissions(
        resourceModel,
        record,
        auth,
        context,
      ),
    } as unknown as HydratedRecord,
    'manage',
  );

  const query = { resourceModel, resourceId: record.id };
  const queryKey = billingAccountResolveQueryKey({ query });
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: apiQuery((opts: Parameters<typeof billingAccountResolve>[0]) =>
      billingAccountResolve({ ...opts, query, throwOnError: true }),
    ),
    throwOnError: false,
  });
  const resolved = data?.data;
  const assignedBillingResourceId =
    resolved?.resolvedFromModel === resourceModel ? resolved.billingResourceId : null;

  const refreshResolved = () => queryClient.invalidateQueries({ queryKey });
  const assignMutation = useMutation({
    mutationFn: (billingAccountId: string) =>
      apiMutation(billingResourceCreate<true>)({
        body: { ...billingResourceKeysOf(resource), billingAccountId },
        throwOnError: true,
      }),
    onSuccess: () => {
      setSelectedAccountId('');
      return refreshResolved();
    },
  });
  const removeMutation = useMutation({
    mutationFn: (id: string) =>
      apiMutation(billingResourceDelete<true>)({ path: { id }, throwOnError: true }),
    onSuccess: refreshResolved,
  });
  const isChanging = assignMutation.isPending || removeMutation.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {resolved ? <CardDescription>{describePayer(resolved)}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-3">
        <SkeletonStatus isLoading={isLoading} />
        {!isLoading && !resolved ? (
          <p role="alert" className="text-sm text-destructive">
            The billing account could not be loaded.
          </p>
        ) : null}
        {resolved?.status ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2">
              <span>{resolved.billingAccount?.name ?? 'Private billing account'}</span>
              <BillingAccountStatusBadge status={resolved.status} />
            </div>
            {canManage && assignedBillingResourceId ? (
              <Button
                size="sm"
                variant="outline"
                disabled={isChanging}
                onClick={() => removeMutation.mutate(assignedBillingResourceId)}
              >
                Remove
              </Button>
            ) : null}
          </div>
        ) : null}
        {canManage && availableAccounts.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Select billing account"
              className="h-9 w-auto"
              placeholder="Choose a billing account"
              options={availableAccounts.map(({ id, name, status }) => ({
                value: id,
                label: `${name} (${lowerCase(status)})`,
              }))}
              value={selectedAccountId}
              onChange={setSelectedAccountId}
            />
            <Button
              size="sm"
              disabled={!selectedAccountId || isChanging}
              onClick={() => assignMutation.mutate(selectedAccountId)}
            >
              Assign account
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};
