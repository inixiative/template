/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { providerAuthenticatesThroughIntegrationFamily } from '@inixiative/integrations/catalog/providerAuthenticatesThroughIntegrationFamily';
import type { MeCreateIntegrationData } from '@template/sdk';
import { integrationFamilyName } from '@template/shared/integrations/integrationFamilyName';
import { Button } from '@template/ui/components/primitives';
import { CreateIntegrationModal } from '@template/ui/components/settings/CreateIntegrationModal';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import {
  createOptimisticListTarget,
  useOptimisticMutation,
} from '@template/ui/hooks/useOptimisticMutation';
import { usePermissions } from '@template/ui/hooks/usePermissions';
import type { OwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { integrationContextQueries } from '@template/ui/lib/integrationContextQueries';
import { integrationFamilyLabel } from '@template/ui/lib/integrationFamilyLabel';
import {
  type IntegrationProvider,
  integrationProviderEntry,
} from '@template/ui/lib/integrationProviders';
import {
  type OwnerIntegrationFamily,
  ownerIntegrationFamiliesQueryOptions,
} from '@template/ui/lib/ownerIntegrationFamiliesQueryOptions';
import {
  type OwnerIntegration,
  ownerIntegrationsQueryOptions,
} from '@template/ui/lib/ownerIntegrationsQueryOptions';
import { type EditorKeyOf, integrationDraftKey, useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

type CreateIntegrationProps = {
  context: AuthenticatedContext;
  ownerModel?: OwnerModel;
  provider: IntegrationProvider | null;
  onClose: () => void;
};

export const CreateIntegration = ({
  context,
  ownerModel,
  provider,
  onClose,
}: CreateIntegrationProps) => {
  const navigateKeepingSearchParams = useAppStore(
    (state) => state.navigation.navigateKeepingSearchParams,
  );
  const { ownerKey } = usePermissions('integration', undefined, ownerModel);
  const integrationQueries = integrationContextQueries(context, { ownerModel });
  const createMutation = useOptimisticMutation({
    mutationFn: ({
      body,
    }: {
      body: Pick<MeCreateIntegrationData['body'], 'name' | 'provider' | 'integrationFamilyId'>;
      draftKey: EditorKeyOf<'integration'>;
    }) => integrationQueries.create.mutationFn({ body }),
    targets: [
      createOptimisticListTarget<OwnerIntegration>({
        queryKey: ownerIntegrationsQueryOptions(integrationQueries).queryKey,
        operation: 'create',
      }),
    ],
    mutationOptions: {
      onSuccess: (_data, { draftKey }) => {
        useAppStore.getState().editors.integration.remove(draftKey);
      },
    },
  });

  const renderForm = (integrationFamilies: OwnerIntegrationFamily[]) => {
    const fixedFamilyId = integrationFamilies.length === 1 ? integrationFamilies[0]?.id : undefined;
    const draftKey = integrationDraftKey(ownerKey, provider, fixedFamilyId);
    const integrationFamilyChoices =
      integrationFamilies.length > 1
        ? integrationFamilies.map((integrationFamily) => ({
            value: integrationFamily.id,
            label: integrationFamilyLabel(integrationFamily),
          }))
        : undefined;
    return (
      <CreateIntegrationModal
        draftKey={draftKey}
        provider={provider}
        integrationFamilyChoices={integrationFamilyChoices}
        onClose={onClose}
        onSubmit={(body) =>
          createMutation.mutate(
            {
              body: fixedFamilyId ? { ...body, integrationFamilyId: fixedFamilyId } : body,
              draftKey,
            },
            { onSuccess: onClose },
          )
        }
        isSaving={createMutation.isPending}
      />
    );
  };

  const familyKey = findProvider(provider)?.integrationFamily;
  if (!provider || !familyKey) return renderForm([]);

  return (
    <Skeleton
      query={ownerIntegrationFamiliesQueryOptions(context, { ownerModel })}
      errorMessage="Integration families could not be loaded."
    >
      {(integrationFamilies) => {
        if (!integrationFamilies) return null;
        const familiesOfKey = integrationFamilies.filter(({ key }) => key === familyKey);
        if (familiesOfKey.length || !providerAuthenticatesThroughIntegrationFamily(provider))
          return renderForm(familiesOfKey);
        return (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm">
            <span>
              {integrationProviderEntry(provider).label} signs in through a{' '}
              {integrationFamilyName(familyKey)} family. Set one up first.
            </span>
            <Button
              type="button"
              size="sm"
              onClick={() =>
                navigateKeepingSearchParams('/settings/integrations/families', 'context')
              }
            >
              Set up a {integrationFamilyName(familyKey)} family
            </Button>
          </div>
        );
      }}
    </Skeleton>
  );
};
