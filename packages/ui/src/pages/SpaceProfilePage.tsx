/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { Page } from '@template/ui/components';
import { ProfileFormCard } from '@template/ui/components/settings';
import { createOptimisticRecordTarget, useOptimisticMutation } from '@template/ui/hooks';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export const SpaceProfilePage = () => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const spaceId = context.space!.id;

  const profileQuery = apiQueryOptions(sdk.space.protected, {
    path: { id: spaceId },
  });

  const updateMutation = useOptimisticMutation({
    mutationFn: apiMutation(sdk.space.update),
    targets: [createOptimisticRecordTarget({ queryKey: profileQuery.queryKey })],
  });

  return (
    <Page title="Profile" description="Your space's name and slug">
      <div className="max-w-2xl space-y-6">
        <ProfileFormCard
          key={spaceId}
          query={profileQuery}
          isSaving={updateMutation.isPending}
          onSave={(body, options) =>
            updateMutation.mutate({ path: { id: spaceId }, body }, options)
          }
        />
      </div>
    </Page>
  );
};
