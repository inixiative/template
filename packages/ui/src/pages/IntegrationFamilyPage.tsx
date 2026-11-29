/**
 * @atlas
 * @kind page
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import { useQuery } from '@tanstack/react-query';
import type { HydratedRecord } from '@template/db';
import { integrationFamilyRead, integrationFamilyReadQueryKey } from '@template/sdk';
import { Button, Page, SkeletonStatus } from '@template/ui/components';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import { apiQuery } from '@template/ui/lib/apiQuery';
import {
  type IntegrationListQuery,
  integrationContextQueries,
} from '@template/ui/lib/integrationContextQueries';
import { integrationProviders } from '@template/ui/lib/integrationProviders';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { countBy, startCase } from 'lodash-es';

const membershipOwnerModels: string[] = ['OrganizationUser', 'SpaceUser'];

export type IntegrationFamilyPageProps = {
  integrationFamilyId: string;
};

export const IntegrationFamilyPage = ({ integrationFamilyId }: IntegrationFamilyPageProps) => {
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const path = { id: integrationFamilyId };
  const familyQuery = useQuery({
    queryKey: integrationFamilyReadQueryKey({ path }),
    queryFn: apiQuery((opts: Parameters<typeof integrationFamilyRead>[0]) =>
      integrationFamilyRead({ ...opts, path, throwOnError: true }),
    ),
    throwOnError: false,
  });
  const integrationFamily = familyQuery.data?.data;

  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const memberQueries = integrationFamily
    ? integrationContextQueries(context, {
        ownedByMyMembership: membershipOwnerModels.includes(integrationFamily.ownerModel),
      })
    : undefined;
  const memberListQuery: IntegrationListQuery = {
    pageSize: 1000,
    searchFields: { integrationFamilyId: { equals: integrationFamilyId } },
  };
  const membersQuery = useQuery({
    queryKey: memberQueries?.readManyQueryKey(memberListQuery) ?? ['integrationFamilyMembers'],
    queryFn: async () => (await memberQueries?.readMany({ query: memberListQuery }))?.data ?? [],
    enabled: memberQueries?.owner.ownerModel === integrationFamily?.ownerModel,
    throwOnError: false,
  });
  const integrationsPerProvider = countBy(membersQuery.data ?? [], 'provider');

  const backToIntegrations = (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => navigateKeepingSearchParams('/settings/integrations', 'context')}
    >
      <Icon icon="lucide:arrow-left" className="mr-1.5 h-4 w-4" />
      Back to integrations
    </Button>
  );

  if (!familyQuery.isLoading && !integrationFamily)
    return (
      <Page title="Integration family not found" actions={backToIntegrations}>
        <p className="text-sm text-muted-foreground">
          This integration family could not be loaded or you do not have permission to view it.
        </p>
      </Page>
    );

  return (
    <Page
      title={integrationFamily ? startCase(integrationFamily.key) : 'Integration family'}
      description="Settings every integration in this family shares"
      actions={backToIntegrations}
    >
      <SkeletonStatus isLoading={familyQuery.isLoading} />
      {integrationFamily ? (
        <div className="space-y-4">
          <ul aria-label="Products in this family" className="flex flex-wrap items-center gap-3">
            {integrationFamily.providers.map((provider) => {
              const count = integrationsPerProvider[provider] ?? 0;
              const { label, icon } = integrationProviders[provider];
              return (
                <li
                  key={provider}
                  data-testid={`integration-family-product-${provider}`}
                  data-active={count > 0}
                  title={count > 0 ? `${label}: ${count} connected` : `${label}: not connected`}
                  className="relative"
                >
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
                </li>
              );
            })}
          </ul>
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
