/**
 * @atlas
 * @kind hook
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import {
  db,
  type HookOptions,
  HookTiming,
  includeTargetEntitlements,
  type OrganizationUserWithEntitlements,
  registerDbHook,
  type SpaceUserWithEntitlements,
} from '@template/db';
import type { ArtifactPermission } from '@template/db/generated/client/client';
import { groupBy, uniq } from 'es-toolkit';
import {
  ALL_MUTATION_ACTIONS,
  changedPairs,
  UPDATE_AND_UPSERT_ACTIONS,
} from '#/hooks/shared/hookRows';
import type { OwnerMemberships } from '#/modules/resourceBinding/services/fetchOwnerPermix';
import {
  captureBindingsBeforeChange,
  reconcileCapturedBindings,
} from '#/modules/resourceBinding/services/reconcileResourceBindings';

const stampSourceDeletedAt = async (deletedRows: { id: string; deletedAt: Date }[]) => {
  const byStamp = Map.groupBy(deletedRows, (row) => row.deletedAt.getTime());
  for (const [stamp, rows] of byStamp) {
    await db.resourceBinding.updateManyAndReturn({
      where: {
        sourceModel: 'Artifact',
        sourceArtifactId: { in: rows.map((row) => row.id) },
      },
      data: { sourceDeletedAt: new Date(stamp) },
    });
  }
};

/**
 * Must be registered BEFORE `registerSoftDeleteCascadeHook`:
 * - On `Artifact` soft-delete, `ArtifactEffectivePermission` and folder placements are still intact
 *   so cross-owner bindings can preserve accessible snapshots before `softDeleteCascade` wipes them.
 *   Remaining same-owner bindings get `sourceDeletedAt` stamped (and cleared back to `null` on revive).
 * - On `OrganizationUser`/`SpaceUser` soft-delete, `memberSelfGrant` entitlements are still intact
 *   so `User`-owned bindings relying on the lost membership seat can preserve or drop cleanly.
 */
export const registerResourceBindingReconcileHook = () => {
  // Runs before softDeleteCascade hard-deletes ArtifactEffectivePermission rows on ArtifactPermission tombstone.
  registerDbHook(
    'resourceBindingReconcile:permission',
    'ArtifactPermission',
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    async (options: HookOptions) => {
      const pairs = changedPairs(options);
      const restorePermissions = new Map<string, Partial<ArtifactPermission>>();
      const permissionIds: string[] = [];
      const directArtifactIds: string[] = [];

      for (const { result, previous } of pairs) {
        if (!previous?.id) continue;
        permissionIds.push(previous.id);
        restorePermissions.set(previous.id, previous as Partial<ArtifactPermission>);
        const artifactId = result?.artifactId ?? previous.artifactId;
        if (typeof artifactId === 'string') directArtifactIds.push(artifactId);
      }
      if (restorePermissions.size === 0) return;

      const existingEffective = await db.withoutDeleted(() =>
        db.artifactEffectivePermission.findMany({
          where: { artifactPermissionId: { in: uniq(permissionIds) } },
          select: { artifactId: true },
        }),
      );
      const affectedArtifactIds = uniq([
        ...directArtifactIds,
        ...existingEffective.map((row) => row.artifactId),
      ]);
      const snapshot = await captureBindingsBeforeChange(affectedArtifactIds, {
        restorePermissions,
      });
      await reconcileCapturedBindings(snapshot);
    },
  );

  registerDbHook(
    'resourceBindingReconcile:artifact',
    'Artifact',
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options: HookOptions) => {
      const pairs = changedPairs(options);
      const flippedToDeleted: { id: string; deletedAt: Date }[] = [];
      const flippedToLiveIds: string[] = [];

      for (const { result, previous } of pairs) {
        if (!result?.id || !previous) continue;
        const wasDeleted = previous.deletedAt != null;
        const isDeleted = result.deletedAt != null;
        if (!wasDeleted && isDeleted && result.deletedAt instanceof Date) {
          flippedToDeleted.push({ id: result.id, deletedAt: result.deletedAt });
        } else if (wasDeleted && !isDeleted) {
          flippedToLiveIds.push(result.id);
        }
      }

      if (flippedToDeleted.length > 0) {
        const deletedIds = flippedToDeleted.map((row) => row.id);
        const snapshot = await captureBindingsBeforeChange(deletedIds, {
          includeDeletedSources: true,
        });
        await reconcileCapturedBindings(snapshot);
        await stampSourceDeletedAt(flippedToDeleted);
      }

      if (flippedToLiveIds.length > 0) {
        await db.resourceBinding.updateManyAndReturn({
          where: {
            sourceModel: 'Artifact',
            sourceArtifactId: { in: flippedToLiveIds },
            sourceDeletedAt: { not: null },
          },
          data: { sourceDeletedAt: null },
        });
      }
    },
  );

  registerDbHook(
    'resourceBindingReconcile:member',
    ['OrganizationUser', 'SpaceUser'],
    HookTiming.after,
    UPDATE_AND_UPSERT_ACTIONS,
    async (options: HookOptions) => {
      const removedIds: string[] = [];
      const removedUserIds: string[] = [];
      for (const { result, previous } of changedPairs(options)) {
        if (!result?.id || !previous) continue;
        if (previous.deletedAt == null && result.deletedAt != null) {
          removedIds.push(result.id);
          if (typeof result.userId === 'string') removedUserIds.push(result.userId);
        }
      }
      const uniqueUserIds = uniq(removedUserIds);
      if (uniqueUserIds.length === 0) return;

      const userBindings = await db.withoutDeleted(() =>
        db.resourceBinding.findMany({
          where: {
            ownerModel: 'User',
            userId: { in: uniqueUserIds },
            sourceModel: 'Artifact',
            sourceArtifactId: { not: null },
          },
        }),
      );
      if (userBindings.length === 0) return;

      const [activeOrgUsers, activeSpaceUsers, removedSeats] = await Promise.all([
        db.withoutDeleted(() =>
          db.organizationUser.findMany({
            where: { userId: { in: uniqueUserIds }, organization: {} },
            include: includeTargetEntitlements('OrganizationUser'),
          }),
        ),
        db.withoutDeleted(() =>
          db.spaceUser.findMany({
            where: { userId: { in: uniqueUserIds }, space: {} },
            include: includeTargetEntitlements('SpaceUser'),
          }),
        ),
        options.model === 'OrganizationUser'
          ? db.withDeleted(() =>
              db.organizationUser.findMany({
                where: { id: { in: removedIds } },
                include: includeTargetEntitlements('OrganizationUser'),
              }),
            )
          : db.withDeleted(() =>
              db.spaceUser.findMany({
                where: { id: { in: removedIds } },
                include: includeTargetEntitlements('SpaceUser'),
              }),
            ),
      ]);

      const activeOrgByUser = groupBy(activeOrgUsers, (row) => row.userId);
      const activeSpaceByUser = groupBy(activeSpaceUsers, (row) => row.userId);
      const overrideBeforeMemberships = new Map<string, OwnerMemberships>();

      for (const userId of uniqueUserIds) {
        const extraOrg =
          options.model === 'OrganizationUser'
            ? (removedSeats as OrganizationUserWithEntitlements[])
                .filter((row) => row.userId === userId)
                .map((row) => ({ ...row, deletedAt: null }))
            : [];
        const extraSpace =
          options.model === 'SpaceUser'
            ? (removedSeats as SpaceUserWithEntitlements[])
                .filter((row) => row.userId === userId)
                .map((row) => ({ ...row, deletedAt: null }))
            : [];
        overrideBeforeMemberships.set(userId, {
          organizationUsers: [...(activeOrgByUser[userId] ?? []), ...extraOrg],
          spaceUsers: [...(activeSpaceByUser[userId] ?? []), ...extraSpace],
        });
      }

      const artifactIds = uniq(userBindings.map((b) => b.sourceArtifactId!).filter(Boolean));
      const snapshot = await captureBindingsBeforeChange(artifactIds, {
        onlyBindings: userBindings,
      });
      await reconcileCapturedBindings(snapshot, { overrideBeforeMemberships });
    },
  );
};
