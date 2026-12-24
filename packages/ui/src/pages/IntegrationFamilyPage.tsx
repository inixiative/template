/**
 * @atlas
 * @kind page
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import { providersInIntegrationFamily } from '@inixiative/integrations/catalog/providersInIntegrationFamily';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { HydratedRecord } from '@template/db';
import {
  integrationFamilyRead,
  integrationFamilyReadQueryKey,
  type MeCreateIntegrationData,
} from '@template/sdk';
import { integrationFamilyName } from '@template/shared/integrations/integrationFamilyName';
import { Button, Page, SkeletonStatus } from '@template/ui/components';
import { CreateIntegrationModal } from '@template/ui/components/settings/CreateIntegrationModal';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import { apiQuery } from '@template/ui/lib/apiQuery';
import {
  type IntegrationListQuery,
  integrationContextQueries,
} from '@template/ui/lib/integrationContextQueries';
import { integrationFamilyLabel } from '@template/ui/lib/integrationFamilyLabel';
import {
  type IntegrationProvider,
  integrationProviders,
} from '@template/ui/lib/integrationProviders';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { countBy } from 'es-toolkit';
import { useState } from 'react';

const membershipOwnerModels: string[] = ['OrganizationUser', 'SpaceUser'];

const isOfferedProvider = (key: string): key is IntegrationProvider => key in integrationProviders;

type NewIntegration = Pick<
  MeCreateIntegrationData['body'],
  'name' | 'provider' | 'integrationFamilyId'
>;

export type IntegrationFamilyPageProps = {
  integrationFamilyId: string;
};

export const IntegrationFamilyPage = ({ integrationFamilyId }: IntegrationFamilyPageProps) => {
  const queryClient = useQueryClient();
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const [addingProvider, setAddingProvider] = useState<IntegrationProvider | null>(null);

  const path = { id: integrationFamilyId };
  const familyQuery = useQuery({
    queryKey: integrationFamilyReadQueryKey({ path }),
    queryFn: apiQuery((opts: Parameters<typeof integrationFamilyRead>[0]) =>
      integrationFamilyRead({ ...opts, path, throwOnError: true }),
    ),
    throwOnError: false,
  });
  const integrationFamily = familyQuery.data?.data;

  const memberQueries = integrationFamily
    ? integrationContextQueries(context, {
        ownedByMyMembership: membershipOwnerModels.includes(integrationFamily.ownerModel),
      })
    : undefined;
  const memberListQuery: IntegrationListQuery = {
    pageSize: 1000,
    searchFields: { integrationFamilyId: { equals: integrationFamilyId } },
  };
  const membersQueryKey = memberQueries?.readManyQueryKey(memberListQuery) ?? [
    'integrationFamilyMembers',
  ];
  const membersQuery = useQuery({
    queryKey: membersQueryKey,
    queryFn: async () => (await memberQueries?.readMany({ query: memberListQuery }))?.data ?? [],
    enabled: memberQueries?.owner.ownerModel === integrationFamily?.ownerModel,
    throwOnError: false,
  });
  const integrationsPerProvider = countBy(membersQuery.data ?? [], (item) => item.provider ?? '');

  const addProduct = useMutation({
    mutationFn: async (body: NewIntegration) => {
      if (!memberQueries) throw new Error('The integration family is not loaded');
      return memberQueries.create.mutationFn({ body });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: membersQueryKey }),
  });

  const backToFamilies = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => navigateKeepingSearchParams('/settings/integrations/families', 'context')}
    >
      <Icon icon="lucide:arrow-left" className="mr-1.5 h-4 w-4" />
      Back to families
    </Button>
  );

  if (!familyQuery.isLoading && !integrationFamily)
    return (
      <Page title="Integration family not found" actions={backToFamilies}>
        <p className="text-sm text-muted-foreground">
          This integration family could not be loaded or you do not have permission to view it.
        </p>
      </Page>
    );

  const products = integrationFamily
    ? providersInIntegrationFamily(integrationFamily.key)
        .map(({ key }) => key)
        .filter(isOfferedProvider)
    : [];

  return (
    <Page
      title={integrationFamily ? integrationFamily.name : 'Integration family'}
      description={
        integrationFamily
          ? `${integrationFamilyName(integrationFamily.key)}: the access these products share, and the settings every one of them reads`
          : undefined
      }
      actions={backToFamilies}
    >
      <SkeletonStatus isLoading={familyQuery.isLoading} />
      {integrationFamily ? (
        <div className="space-y-4">
          <ul aria-label="Products in this family" className="flex flex-wrap items-center gap-4">
            {products.map((provider) => {
              const count = integrationsPerProvider[provider] ?? 0;
              const { label, icon } = integrationProviders[provider];
              return (
                <li
                  key={provider}
                  data-testid={`integration-family-product-${provider}`}
                  data-active={count > 0}
                  title={count > 0 ? `${label}: ${count} connected` : `${label}: not connected`}
                  className="flex items-center gap-1.5"
                >
                  <span className="relative">
                    <Icon
                      icon={icon}
                      aria-label={label}
                      className={
                        count > 0 ? 'h-6 w-6' : 'h-6 w-6 text-muted-foreground opacity-40 grayscale'
                      }
                    />
                    {count > 1 ? (
                      <span className="absolute -right-2 -top-2 rounded-full bg-primary px-1 font-mono text-[10px] text-primary-foreground">
                        {count}
                      </span>
                    ) : null}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Add ${label}`}
                    onClick={() => setAddingProvider(provider)}
                  >
                    <Icon icon="lucide:plus" className="h-4 w-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
          {addProduct.isError ? (
            <p role="alert" className="text-xs text-destructive">
              {addProduct.error instanceof Error
                ? addProduct.error.message
                : 'The product could not be added.'}
            </p>
          ) : null}
          {addingProvider ? (
            <CreateIntegrationModal
              provider={addingProvider}
              integrationFamilyChoices={[
                { value: integrationFamily.id, label: integrationFamilyLabel(integrationFamily) },
              ]}
              onClose={() => setAddingProvider(null)}
              onSubmit={(body) =>
                addProduct.mutate(body, { onSuccess: () => setAddingProvider(null) })
              }
              isSaving={addProduct.isPending}
            />
          ) : null}
          <SettingTreeView
            target={{
              model: 'IntegrationFamily',
              id: integrationFamily.id,
              record: integrationFamily as unknown as HydratedRecord,
              integrationFamilyKey: integrationFamily.key,
            }}
            title="Family settings"
            hideWhenEmpty={false}
          />
        </div>
      ) : null}
    </Page>
  );
};
