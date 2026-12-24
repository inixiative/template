/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { queryOptions } from '@tanstack/react-query';
import {
  type SpaceUpdateData,
  spaceProtected,
  spaceProtectedQueryKey,
  spaceUpdate,
} from '@template/sdk';
import { Page, Skeleton } from '@template/ui/components';
import { ProfileFormCard } from '@template/ui/components/settings';
import { useOptimisticMutation } from '@template/ui/hooks';
import { apiMutation } from '@template/ui/lib/apiMutation';
import { apiQuery } from '@template/ui/lib/apiQuery';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

export const SpaceProfilePage = () => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const spaceId = context.space!.id;
  const detailQueryKey = spaceProtectedQueryKey({ path: { id: spaceId } });

  const profileQuery = queryOptions({
    queryKey: detailQueryKey,
    queryFn: apiQuery((opts: Parameters<typeof spaceProtected>[0]) =>
      spaceProtected({ ...opts, path: { id: spaceId } }),
    ),
  });

  const updateMutation = useOptimisticMutation({
    mutationFn: apiMutation((payload: Omit<SpaceUpdateData, 'url'>) => spaceUpdate(payload)),
    targets: [
      {
        queryKey: detailQueryKey,
        optimisticUpdate: (old, payload: Omit<SpaceUpdateData, 'url'>) => {
          const cached = old as { data?: Record<string, unknown> } | undefined;
          if (!cached?.data) return cached;
          return { ...cached, data: { ...cached.data, ...payload.body } };
        },
      },
    ],
  });

  return (
    <Page title="Profile" description="Your space's name and slug">
      <div className="max-w-2xl space-y-6">
        <Skeleton query={profileQuery}>
          {(profile) => (
            <ProfileFormCard
              key={spaceId}
              profile={profile?.data}
              isSaving={updateMutation.isPending}
              onSave={(body, options) =>
                updateMutation.mutate({ path: { id: spaceId }, body }, options)
              }
            />
          )}
        </Skeleton>
      </div>
    </Page>
  );
};
