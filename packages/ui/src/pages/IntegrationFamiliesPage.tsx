/**
 * @atlas
 * @kind page
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IntegrationFamilyKey } from '@template/db/generated/client/enums';
import { integrationFamilyName } from '@template/shared/integrations/integrationFamilyName';
import { Button, Input, Label, Page, Select, SkeletonStatus } from '@template/ui/components';
import { useOwnerIntegrationFamilies } from '@template/ui/hooks';
import { integrationFamilyLabel } from '@template/ui/lib/integrationFamilyLabel';
import type { MyMembershipOwnership } from '@template/ui/lib/myMembership';
import { permissionCheckTargetForTenantContext } from '@template/ui/lib/permissionCheckTargetForTenantContext';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useId, useState } from 'react';

const integrationFamilyKeyOptions = Object.values(IntegrationFamilyKey).map((key) => ({
  value: key,
  label: integrationFamilyName(key),
}));

type IntegrationFamilyOwnerSectionProps = {
  context: AuthenticatedContext;
  ownership?: MyMembershipOwnership;
  title: string;
  description: string;
};

const IntegrationFamilyOwnerSection = ({
  context,
  ownership,
  title,
  description,
}: IntegrationFamilyOwnerSectionProps) => {
  const queryClient = useQueryClient();
  const permissions = useAppStore((state) => state.permissions);
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const owned = useOwnerIntegrationFamilies(context, Boolean(ownership?.ownedByMyMembership));
  const keySelectId = useId();
  const nameInputId = useId();
  const [name, setName] = useState('');
  const [key, setKey] = useState<IntegrationFamilyKey>(IntegrationFamilyKey.google);
  const canManage =
    ownership?.ownedByMyMembership ||
    permissions.check(...permissionCheckTargetForTenantContext(context), 'manage');

  const setUp = useMutation({
    throwOnError: false,
    mutationFn: () => owned.create({ body: { key, name: name.trim() } }),
    onSuccess: () => {
      setName('');
      return queryClient.invalidateQueries({ queryKey: owned.queryKey });
    },
  });

  return (
    <section className="space-y-2" aria-label={title}>
      <div className="flex items-baseline gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="truncate text-xs text-muted-foreground">{description}</span>
      </div>
      <SkeletonStatus isLoading={owned.isLoading} />
      {owned.isError ? (
        <p role="alert" className="text-xs text-destructive">
          Integration families could not be loaded.
        </p>
      ) : null}
      {!owned.isLoading && !owned.integrationFamilies.length ? (
        <p className="text-xs text-muted-foreground">No families set up yet.</p>
      ) : null}
      <ul className="divide-y rounded-md border">
        {owned.integrationFamilies.map((integrationFamily) => (
          <li key={integrationFamily.id} className="flex items-center justify-between px-4 py-2">
            <span className="text-sm">{integrationFamilyLabel(integrationFamily)}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                navigateKeepingSearchParams(
                  `/settings/integrations/families/${integrationFamily.id}`,
                  'context',
                )
              }
            >
              Open
            </Button>
          </li>
        ))}
      </ul>
      {canManage ? (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim()) setUp.mutate();
          }}
        >
          <div className="space-y-1">
            <Label htmlFor={keySelectId}>Family</Label>
            <Select
              id={keySelectId}
              value={key}
              onChange={setKey}
              options={integrationFamilyKeyOptions}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={nameInputId}>Name</Label>
            <Input
              id={nameInputId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={`Our ${integrationFamilyName(key)}`}
            />
          </div>
          <Button type="submit" size="sm" disabled={setUp.isPending || !name.trim()}>
            <Icon icon="lucide:plus" className="mr-1.5 h-4 w-4" />
            Set up family
          </Button>
        </form>
      ) : null}
      {setUp.isError ? (
        <p role="alert" className="text-xs text-destructive">
          The family could not be set up. Its name must be new among this owner's families.
        </p>
      ) : null}
    </section>
  );
};

export const IntegrationFamiliesPage = () => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const tenant = context.space ?? context.organization;
  const hasMembership = useAppStore((state) =>
    context.space
      ? Boolean(state.auth.spaceUsers?.[context.space.id])
      : context.organization
        ? Boolean(state.auth.organizationUsers?.[context.organization.id])
        : false,
  );

  return (
    <Page
      title="Integration families"
      description="Set up a vendor's shared access once, then add its products"
    >
      <div className="space-y-6">
        {tenant ? (
          <IntegrationFamilyOwnerSection
            context={context}
            title={`${tenant.name}'s families`}
            description={`Shared access for all of ${tenant.name}.`}
          />
        ) : (
          <IntegrationFamilyOwnerSection
            context={context}
            title="Your families"
            description="Shared access you set up for yourself."
          />
        )}
        {tenant && hasMembership ? (
          <IntegrationFamilyOwnerSection
            context={context}
            ownership={{ ownedByMyMembership: true }}
            title={`Yours in ${tenant.name}`}
            description={`Shared access set up as you within ${tenant.name}.`}
          />
        ) : null}
      </div>
    </Page>
  );
};
