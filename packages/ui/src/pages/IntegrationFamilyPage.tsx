/**
 * @atlas
 * @kind page
 * @partOf feature:integrations, primitive:ui
 * @uses primitive:sdk, primitive:authz
 */
import { Icon } from '@iconify/react';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import type { HydratedRecord } from '@template/db';
import {
  type IntegrationFamilyReadResponse,
  type MeCreateIntegrationData,
  sdk,
} from '@template/sdk';
import { integrationFamilyName } from '@template/shared/integrations/integrationFamilyName';
import { Button, CardSkeleton, Page, Skeleton } from '@template/ui/components';
import { CreateIntegrationModal } from '@template/ui/components/settings/CreateIntegrationModal';
import {
  type IntegrationFamilyMember,
  IntegrationFamilyProducts,
} from '@template/ui/components/settings/IntegrationFamilyProducts';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import { useLoadedData, usePermissions } from '@template/ui/hooks';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import {
  authenticatedContextToMembershipOwnerModel,
  authenticatedContextToTenantOwnerModel,
  isMembershipOwnerModel,
} from '@template/ui/lib/authenticatedContextToOwner';
import { describeError } from '@template/ui/lib/describeError';
import { integrationContextQueries } from '@template/ui/lib/integrationContextQueries';
import type { IntegrationListQuery } from '@template/ui/lib/integrationOwnerQueries';
import type { IntegrationProvider } from '@template/ui/lib/integrationProviders';
import { type EditorKeyOf, integrationDraftKey, useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';
import { useState } from 'react';

type NewIntegration = Pick<
  MeCreateIntegrationData['body'],
  'name' | 'provider' | 'integrationFamilyId'
>;

type IntegrationFamilyDetailsProps = {
  integrationFamily: IntegrationFamilyReadResponse['data'];
};

const IntegrationFamilyDetails = ({ integrationFamily }: IntegrationFamilyDetailsProps) => {
  const queryClient = useQueryClient();
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const [addingProvider, setAddingProvider] = useState<IntegrationProvider | null>(null);

  const ownerModel = isMembershipOwnerModel(integrationFamily.ownerModel)
    ? (authenticatedContextToMembershipOwnerModel(context) ?? undefined)
    : authenticatedContextToTenantOwnerModel(context);
  const { ownerKey } = usePermissions('integration', undefined, ownerModel);
  const memberQueries = integrationContextQueries(context, { ownerModel });
  const memberListQuery: IntegrationListQuery = {
    pageSize: 1000,
    searchFields: { integrationFamily: { id: { equals: integrationFamily.id } } },
  };
  const familyMembersQuery = queryOptions({
    queryKey: memberQueries.readManyQueryKey(memberListQuery),
    queryFn: async () => (await memberQueries.readMany({ query: memberListQuery })).data,
  });
  const isOwnedByContext = memberQueries.owner.ownerModel === integrationFamily.ownerModel;

  const addProduct = useMutation({
    mutationFn: ({ body }: { body: NewIntegration; draftKey: EditorKeyOf<'integration'> }) =>
      memberQueries.create.mutationFn({ body }),
    onSuccess: (_data, { draftKey }) => {
      useAppStore.getState().editors.integration.remove(draftKey);
      return queryClient.invalidateQueries({ queryKey: familyMembersQuery.queryKey });
    },
  });

  const renderProducts = (members?: IntegrationFamilyMember[]) => (
    <IntegrationFamilyProducts
      integrationFamilyKey={integrationFamily.key}
      members={members}
      onAdd={setAddingProvider}
    />
  );

  const addingDraftKey = addingProvider
    ? integrationDraftKey(ownerKey, addingProvider, integrationFamily.id)
    : null;

  return (
    <div className="space-y-4">
      {isOwnedByContext ? (
        <Skeleton query={familyMembersQuery}>{renderProducts}</Skeleton>
      ) : (
        renderProducts([])
      )}
      {addProduct.isError ? (
        <p role="alert" className="text-xs text-destructive">
          {describeError(addProduct.error).message}
        </p>
      ) : null}
      {addingProvider && addingDraftKey ? (
        <CreateIntegrationModal
          draftKey={addingDraftKey}
          provider={addingProvider}
          onClose={() => setAddingProvider(null)}
          onSubmit={(body) =>
            addProduct.mutate(
              {
                body: { ...body, integrationFamilyId: integrationFamily.id },
                draftKey: addingDraftKey,
              },
              { onSuccess: () => setAddingProvider(null) },
            )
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
  );
};

export type IntegrationFamilyPageProps = {
  integrationFamilyId: string;
};

export const IntegrationFamilyPage = ({ integrationFamilyId }: IntegrationFamilyPageProps) => {
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const path = { id: integrationFamilyId };
  const familyQuery = apiQueryOptions(sdk.integrationFamily.read, { path });
  const integrationFamily = useLoadedData(familyQuery)?.data;

  return (
    <Page
      title={integrationFamily ? integrationFamily.name : 'Integration family'}
      description={
        integrationFamily
          ? `${integrationFamilyName(integrationFamily.key)}: the access these products share, and the settings every one of them reads`
          : undefined
      }
      actions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigateKeepingSearchParams('/settings/integrations/families', 'context')}
        >
          <Icon icon="lucide:arrow-left" className="mr-1.5 h-4 w-4" />
          Back to families
        </Button>
      }
    >
      <Skeleton
        query={familyQuery}
        errorMessage="This integration family could not be loaded or you do not have permission to view it."
      >
        {(loaded) =>
          loaded ? (
            <IntegrationFamilyDetails key={loaded.data.id} integrationFamily={loaded.data} />
          ) : (
            <CardSkeleton />
          )
        }
      </Skeleton>
    </Page>
  );
};
