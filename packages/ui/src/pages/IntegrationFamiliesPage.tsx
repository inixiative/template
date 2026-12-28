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
import {
  Button,
  Input,
  Label,
  List,
  ListRow,
  Page,
  Select,
  Skeleton,
} from '@template/ui/components';
import { useHasTenantMembership } from '@template/ui/hooks';
import {
  authenticatedContextToMembershipOwnerModel,
  isMembershipOwnerModel,
  type OwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { describeError } from '@template/ui/lib/describeError';
import { integrationFamilyContextQueries } from '@template/ui/lib/integrationFamilyContextQueries';
import { integrationFamilyLabel } from '@template/ui/lib/integrationFamilyLabel';
import { ownerIntegrationFamiliesQueryOptions } from '@template/ui/lib/ownerIntegrationFamiliesQueryOptions';
import { tenantContextToPermissionCheckTarget } from '@template/ui/lib/tenantContextToPermissionCheckTarget';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useId, useState } from 'react';

const integrationFamilyKeyOptions = Object.values(IntegrationFamilyKey).map((key) => ({
  value: key,
  label: integrationFamilyName(key),
}));

type IntegrationFamilyOwnerSectionProps = {
  context: AuthenticatedContext;
  ownerModel?: OwnerModel;
  title: string;
  description: string;
};

const IntegrationFamilyOwnerSection = ({
  context,
  ownerModel,
  title,
  description,
}: IntegrationFamilyOwnerSectionProps) => {
  const queryClient = useQueryClient();
  const permissions = useAppStore((state) => state.permissions);
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const familiesQuery = ownerIntegrationFamiliesQueryOptions(context, { ownerModel });
  const keySelectId = useId();
  const nameInputId = useId();
  const [name, setName] = useState('');
  const [key, setKey] = useState<IntegrationFamilyKey>(IntegrationFamilyKey.google);
  const canManage =
    isMembershipOwnerModel(ownerModel) ||
    permissions.check(...tenantContextToPermissionCheckTarget(context), 'manage');

  const setUp = useMutation({
    mutationFn: () =>
      integrationFamilyContextQueries(context, { ownerModel }).create({
        body: { key, name: name.trim() },
      }),
    onSuccess: () => {
      setName('');
      return queryClient.invalidateQueries({ queryKey: familiesQuery.queryKey });
    },
  });

  return (
    <section className="space-y-2" aria-label={title}>
      <div className="flex items-baseline gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="truncate text-xs text-muted-foreground">{description}</span>
      </div>
      <Skeleton query={familiesQuery} errorMessage="Integration families could not be loaded.">
        {(integrationFamilies) => (
          <List
            items={integrationFamilies}
            emptyMessage="No families set up yet."
            renderItem={(integrationFamily) => (
              <ListRow
                key={integrationFamily.id}
                name={integrationFamilyLabel(integrationFamily)}
                actions={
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
                }
              />
            )}
          />
        )}
      </Skeleton>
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
          {describeError(setUp.error).message}
        </p>
      ) : null}
    </section>
  );
};

export const IntegrationFamiliesPage = () => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const tenant = context.space ?? context.organization;
  const hasMembership = useHasTenantMembership(context);
  const membershipOwnerModel = authenticatedContextToMembershipOwnerModel(context);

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
        {tenant && hasMembership && membershipOwnerModel ? (
          <IntegrationFamilyOwnerSection
            context={context}
            ownerModel={membershipOwnerModel}
            title={`Yours in ${tenant.name}`}
            description={`Shared access set up as you within ${tenant.name}.`}
          />
        ) : null}
      </div>
    </Page>
  );
};
