/**
 * @atlas
 * @kind component
 * @partOf feature:billing, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { type QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { HydratedRecord } from '@template/db';
import { polymorphicArmKeys } from '@template/db/utils/polymorphicArmKeys';
import {
  billingResourceCreate,
  billingResourceDelete,
  organizationUserResolveBillingAccount,
  organizationUserResolveBillingAccountQueryKey,
  type ProjectResolveBillingAccountResponse,
  projectIntegrationResolveBillingAccount,
  projectIntegrationResolveBillingAccountQueryKey,
  projectResolveBillingAccount,
  projectResolveBillingAccountQueryKey,
  spaceResolveBillingAccount,
  spaceResolveBillingAccountQueryKey,
  spaceUserResolveBillingAccount,
  spaceUserResolveBillingAccountQueryKey,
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

type MembershipKeys = { organizationId: string; userId: string };

export type BillableResource =
  | { resourceModel: 'Space'; record: { id: string; organizationId: string } }
  | { resourceModel: 'OrganizationUser'; record: { id: string } & MembershipKeys }
  | { resourceModel: 'SpaceUser'; record: { id: string; spaceId: string } & MembershipKeys }
  | { resourceModel: 'Project' | 'ProjectIntegration'; record: { id: string } };

export type ResourceBillingAccountSelectorProps = {
  resource: BillableResource;
  availableBillingAccounts: readonly Pick<OwnerBillingAccount, 'id' | 'name' | 'status'>[];
};

type ResolveOptions = Parameters<typeof projectResolveBillingAccount<true>>[0];

const resolveQueries: Record<
  BillableResource['resourceModel'],
  {
    resolveQueryKey: (opts: Pick<ResolveOptions, 'path'>) => QueryKey;
    resolve: (opts: ResolveOptions) => ReturnType<typeof projectResolveBillingAccount<true>>;
  }
> = {
  Space: {
    resolveQueryKey: spaceResolveBillingAccountQueryKey,
    resolve: spaceResolveBillingAccount<true>,
  },
  OrganizationUser: {
    resolveQueryKey: organizationUserResolveBillingAccountQueryKey,
    resolve: organizationUserResolveBillingAccount<true>,
  },
  SpaceUser: {
    resolveQueryKey: spaceUserResolveBillingAccountQueryKey,
    resolve: spaceUserResolveBillingAccount<true>,
  },
  Project: {
    resolveQueryKey: projectResolveBillingAccountQueryKey,
    resolve: projectResolveBillingAccount<true>,
  },
  ProjectIntegration: {
    resolveQueryKey: projectIntegrationResolveBillingAccountQueryKey,
    resolve: projectIntegrationResolveBillingAccount<true>,
  },
};

const describePayer = ({
  source,
  resolvedFromModel,
}: ProjectResolveBillingAccountResponse['data']): string => {
  if (!source || !resolvedFromModel) return 'No billing account pays for this yet.';
  if (source === 'billingResource')
    return `Paid by the account assigned to the ${lowerCase(resolvedFromModel)}.`;
  return `Paid by the default account of the ${lowerCase(resolvedFromModel)}.`;
};

export const ResourceBillingAccountSelector = ({
  resource,
  availableBillingAccounts,
}: ResourceBillingAccountSelectorProps) => {
  const queryClient = useQueryClient();
  const auth = useAppStore((state) => state.auth);
  const context = useAppStore((state) => state.tenant.context);
  const permissions = useAppStore((state) => state.permissions);
  const [selectedBillingAccountId, setSelectedBillingAccountId] = useState('');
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

  const path = { id: record.id };
  const { resolveQueryKey, resolve } = resolveQueries[resourceModel];
  const queryKey = resolveQueryKey({ path });
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: apiQuery((opts: Omit<ResolveOptions, 'path'>) =>
      resolve({ ...opts, path, throwOnError: true }),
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
        body: {
          billingAccountId,
          resourceModel,
          ...polymorphicArmKeys('BillingResource', 'resourceModel', resourceModel, record),
        },
        throwOnError: true,
      }),
    onSuccess: () => {
      setSelectedBillingAccountId('');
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
        <CardTitle>Billing account</CardTitle>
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
        {canManage && availableBillingAccounts.length ? (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Select billing account"
              className="h-9 w-auto"
              placeholder="Choose a billing account"
              options={availableBillingAccounts.map(({ id, name, status }) => ({
                value: id,
                label: `${name} (${lowerCase(status)})`,
              }))}
              value={selectedBillingAccountId}
              onChange={setSelectedBillingAccountId}
            />
            <Button
              size="sm"
              disabled={!selectedBillingAccountId || isChanging}
              onClick={() => assignMutation.mutate(selectedBillingAccountId)}
            >
              Assign account
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};
