/**
 * @atlas
 * @kind hook
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { type HookOptions, HookTiming, registerDbHook } from '@template/db';
import { uniq } from 'es-toolkit';
import { fetchDescendantIds } from '#/hooks/artifactTree/fetchArtifactTreeAround';
import { reparentOrphanedArtifacts } from '#/hooks/artifactTree/reparentOrphanedArtifacts';
import { syncArtifactAncestors } from '#/hooks/artifactTree/syncArtifactAncestors';
import { syncPermissionDescendants } from '#/hooks/artifactTree/syncPermissionDescendants';
import { ALL_MUTATION_ACTIONS, changedPairs, isDeleteAction } from '#/hooks/shared/hookRows';
import { reconcileCapturedBindings } from '#/modules/resourceBinding/services/applyBindingReconciliation';
import { captureBindingsBeforeChange } from '#/modules/resourceBinding/services/captureBindingSnapshot';
import { filterUnsuppressedArtifactIds } from '#/modules/resourceBinding/services/reconcileScope';

export const registerArtifactTreeHook = () => {
  registerDbHook(
    'artifactTree:placement',
    'ArtifactPlacement',
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    async (options: HookOptions) => {
      const pairs = changedPairs(options);
      const isDelete = isDeleteAction(options.action);
      const artifactIds = pairs.flatMap(({ result, previous }) => {
        const id = result?.artifactId ?? previous?.artifactId;
        return typeof id === 'string' ? [id] : [];
      });

      const affectedIds =
        artifactIds.length > 0
          ? filterUnsuppressedArtifactIds([...(await fetchDescendantIds(uniq(artifactIds)))])
          : [];
      const snapshot = await captureBindingsBeforeChange(affectedIds);

      const reparentedIds = isDelete
        ? await reparentOrphanedArtifacts(artifactIds)
        : new Set<string>();
      const remainingIds = artifactIds.filter((id) => !reparentedIds.has(id));
      await syncArtifactAncestors(remainingIds);

      await reconcileCapturedBindings(snapshot);
    },
  );

  registerDbHook(
    'artifactTree:permission',
    'ArtifactPermission',
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    async (options: HookOptions) => {
      const permissionIds = changedPairs(options).flatMap(({ result, previous }) => {
        const id = result?.id ?? previous?.id;
        return typeof id === 'string' ? [id] : [];
      });
      await syncPermissionDescendants(permissionIds);
    },
  );
};
