/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { findProvider } from '@inixiative/integrations/catalog/findProvider';
import { providerAuthenticatesThroughIntegrationFamily } from '@inixiative/integrations/catalog/providerAuthenticatesThroughIntegrationFamily';
import { integrationFamilyName } from '@template/shared/integrations/integrationFamilyName';
import { Button } from '@template/ui/components/primitives';
import { CreateIntegrationModal } from '@template/ui/components/settings/CreateIntegrationModal';
import { Skeleton } from '@template/ui/components/utility/Skeleton';
import {
  createOptimisticListTarget,
  useOptimisticMutation,
} from '@template/ui/hooks/useOptimisticMutation';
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
import { useAppStore } from '@template/ui/store';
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
  const integrationQueries = integrationContextQueries(context, { ownerModel });
  const createMutation = useOptimisticMutation({
    mutationFn: integrationQueries.create.mutationFn,
    targets: [
      createOptimisticListTarget<OwnerIntegration>({
        queryKey: ownerIntegrationsQueryOptions(integrationQueries).queryKey,
        operation: 'create',
      }),
    ],
  });

  const renderForm = (integrationFamilies: OwnerIntegrationFamily[]) => (
    <CreateIntegrationModal
      provider={provider}
      integrationFamilyChoices={integrationFamilies.map((integrationFamily) => ({
        value: integrationFamily.id,
        label: integrationFamilyLabel(integrationFamily),
      }))}
      onClose={onClose}
      onSubmit={(body) => createMutation.mutate({ body }, { onSuccess: onClose })}
      isSaving={createMutation.isPending}
    />
  );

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
