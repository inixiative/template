/**
 * @atlas
 * @kind hook
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { HookTiming, registerDbHook } from '@template/db';
import { reparentOrphanedArtifacts } from '#/hooks/artifactTree/reparentOrphanedArtifacts';
import { syncArtifactAncestors } from '#/hooks/artifactTree/syncArtifactAncestors';
import { syncPermissionDescendants } from '#/hooks/artifactTree/syncPermissionDescendants';
import { ALL_MUTATION_ACTIONS, changedPairs, isDeleteAction } from '#/hooks/shared/hookRows';

export const registerArtifactTreeHook = () => {
  registerDbHook(
    'artifactTree:placement',
    'ArtifactPlacement',
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    async (options) => {
      const pairs = changedPairs(options);
      const isDelete = isDeleteAction(options.action);
      const artifactIds = pairs.flatMap(({ result, previous }) => {
        const id = result?.artifactId ?? previous?.artifactId;
        return id ? [id] : [];
      });

      const reparentedIds = isDelete
        ? await reparentOrphanedArtifacts(artifactIds)
        : new Set<string>();
      const remainingIds = artifactIds.filter((id) => !reparentedIds.has(id));
      await syncArtifactAncestors(remainingIds);
    },
  );

  registerDbHook(
    'artifactTree:permission',
    'ArtifactPermission',
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    async (options) => {
      const permissionIds = changedPairs(options).flatMap(({ result, previous }) => {
        const id = result?.id ?? previous?.id;
        return id ? [id] : [];
      });
      await syncPermissionDescendants(permissionIds);
    },
  );
};
