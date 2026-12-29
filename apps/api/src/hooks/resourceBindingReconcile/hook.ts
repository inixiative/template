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
import type { ArtifactPermission, Entitlement, Prisma } from '@template/db/generated/client/client';
import type { Role } from '@template/db/generated/client/enums';
import { groupBy, uniq } from 'es-toolkit';
import {
  ALL_MUTATION_ACTIONS,
  changedPairs,
  UPDATE_AND_UPSERT_ACTIONS,
} from '#/hooks/shared/hookRows';
import { reconcileCapturedBindings } from '#/modules/resourceBinding/services/applyBindingReconciliation';
import { captureBindingsBeforeChange } from '#/modules/resourceBinding/services/captureBindingSnapshot';
import type { OwnerMemberships } from '#/modules/resourceBinding/services/fetchOwnerPermix';
import { filterUnsuppressedArtifactIds } from '#/modules/resourceBinding/services/reconcileScope';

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

const withRestoredEntitlements = (
  current: Entitlement[],
  restored: Entitlement[],
): Entitlement[] => {
  if (restored.length === 0) return current;
  const restoredIds = new Set(restored.map((row) => row.id));
  return [
    ...current.filter((row) => !restoredIds.has(row.id)),
    ...restored.map((row) => ({ ...row, deletedAt: null })),
  ];
};

/**
 * Must be registered BEFORE `registerSoftDeleteCascadeHook`:
 * - On `Artifact` soft-delete, `ArtifactEffectivePermission` and folder placements are still intact
 *   so cross-owner bindings can preserve accessible snapshots before `softDeleteCascade` wipes them.
 *   Remaining same-owner bindings get `sourceDeletedAt` stamped (and cleared back to `null` on revive).
 * - On `OrganizationUser`/`SpaceUser` soft-delete or role demotion and `Entitlement` removal,
 *   pre-change seats and entitlements are still reconstructible so affected bindings preserve or drop cleanly.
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
        // Only live-before permissions can lose access; reviving a deleted permission only widens access.
        if (!previous?.id || previous.deletedAt != null) continue;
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
      const affectedArtifactIds = filterUnsuppressedArtifactIds(
        uniq([...directArtifactIds, ...existingEffective.map((row) => row.artifactId)]),
      );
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
        const deletedIds = filterUnsuppressedArtifactIds(flippedToDeleted.map((row) => row.id));
        const snapshot = await captureBindingsBeforeChange(deletedIds, {
          includeDeletedSources: true,
        });
        await reconcileCapturedBindings(snapshot);
        await stampSourceDeletedAt(flippedToDeleted);
      }

      if (flippedToLiveIds.length > 0) {
        // why: use withDeleted so org/space revive cascades (which revive Artifact before ResourceBinding)
        // also clear sourceDeletedAt on bindings about to revive in the same cascade.
        await db.withDeleted(() =>
          db.resourceBinding.updateManyAndReturn({
            where: {
              sourceModel: 'Artifact',
              sourceArtifactId: { in: flippedToLiveIds },
              sourceDeletedAt: { not: null },
            },
            data: { sourceDeletedAt: null },
          }),
        );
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
      const roleChangedById = new Map<string, Role>();
      const roleChangedSeats: {
        organizationId: string;
        spaceId: string | null;
        userId: string;
      }[] = [];
      const affectedUserIds: string[] = [];

      for (const { result, previous } of changedPairs(options)) {
        if (!result?.id || !previous) continue;
        const wasDeleted = previous.deletedAt != null;
        const isDeleted = result.deletedAt != null;
        if (!wasDeleted && isDeleted) {
          removedIds.push(result.id);
          if (typeof result.userId === 'string') affectedUserIds.push(result.userId);
        } else if (!wasDeleted && !isDeleted && previous.role !== result.role) {
          roleChangedById.set(result.id, previous.role as Role);
          if (typeof result.userId === 'string') affectedUserIds.push(result.userId);
          if (typeof result.organizationId === 'string' && typeof result.userId === 'string') {
            roleChangedSeats.push({
              organizationId: result.organizationId,
              spaceId: typeof result.spaceId === 'string' ? result.spaceId : null,
              userId: result.userId,
            });
          }
        }
      }

      const uniqueUserIds = uniq(affectedUserIds);
      if (uniqueUserIds.length === 0) return;

      const ownerFilters: Prisma.ResourceBindingWhereInput[] = [
        { ownerModel: 'User', userId: { in: uniqueUserIds } },
      ];
      for (const seat of roleChangedSeats) {
        if (options.model === 'OrganizationUser') {
          ownerFilters.push({
            ownerModel: 'OrganizationUser',
            organizationId: seat.organizationId,
            userId: seat.userId,
          });
          ownerFilters.push({
            ownerModel: 'SpaceUser',
            organizationId: seat.organizationId,
            userId: seat.userId,
          });
        } else if (seat.spaceId) {
          ownerFilters.push({
            ownerModel: 'SpaceUser',
            organizationId: seat.organizationId,
            spaceId: seat.spaceId,
            userId: seat.userId,
          });
        }
      }

      const bindings = await db.withoutDeleted(() =>
        db.resourceBinding.findMany({
          where: {
            sourceModel: 'Artifact',
            sourceArtifactId: { not: null },
            OR: ownerFilters,
          },
        }),
      );
      if (bindings.length === 0) return;

      const fetchRemovedSeats = async () => {
        if (removedIds.length === 0) return [];
        if (options.model === 'OrganizationUser') {
          return db.withDeleted(() =>
            db.organizationUser.findMany({
              where: { id: { in: removedIds } },
              include: includeTargetEntitlements('OrganizationUser'),
            }),
          );
        }
        return db.withDeleted(() =>
          db.spaceUser.findMany({
            where: { id: { in: removedIds } },
            include: includeTargetEntitlements('SpaceUser'),
          }),
        );
      };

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
        fetchRemovedSeats(),
      ]);

      const beforeOrgUsers: OrganizationUserWithEntitlements[] = activeOrgUsers.map((row) =>
        options.model === 'OrganizationUser' && roleChangedById.has(row.id)
          ? { ...row, role: roleChangedById.get(row.id)! }
          : row,
      );
      const beforeSpaceUsers: SpaceUserWithEntitlements[] = activeSpaceUsers.map((row) =>
        options.model === 'SpaceUser' && roleChangedById.has(row.id)
          ? { ...row, role: roleChangedById.get(row.id)! }
          : row,
      );

      const beforeOrgByUser = groupBy(beforeOrgUsers, (row) => row.userId);
      const beforeSpaceByUser = groupBy(beforeSpaceUsers, (row) => row.userId);
      const overrideBeforeMemberships = new Map<string, OwnerMemberships>();
      const overrideBeforeOrgUsers = new Map<string, OrganizationUserWithEntitlements>();
      const overrideBeforeSpaceUsers = new Map<string, SpaceUserWithEntitlements>();

      for (const seat of beforeOrgUsers) {
        if (options.model === 'OrganizationUser' && roleChangedById.has(seat.id)) {
          overrideBeforeOrgUsers.set(`${seat.organizationId}:${seat.userId}`, seat);
        }
      }
      for (const seat of beforeSpaceUsers) {
        if (options.model === 'SpaceUser' && roleChangedById.has(seat.id)) {
          overrideBeforeSpaceUsers.set(
            `${seat.organizationId}:${seat.spaceId}:${seat.userId}`,
            seat,
          );
        }
      }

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
          organizationUsers: [...(beforeOrgByUser[userId] ?? []), ...extraOrg],
          spaceUsers: [...(beforeSpaceByUser[userId] ?? []), ...extraSpace],
        });
      }

      const artifactIds = filterUnsuppressedArtifactIds(
        uniq(bindings.map((b) => b.sourceArtifactId!).filter(Boolean)),
      );
      const snapshot = await captureBindingsBeforeChange(artifactIds, { onlyBindings: bindings });
      await reconcileCapturedBindings(snapshot, {
        overrideBeforeMemberships,
        overrideBeforeOrgUsers:
          overrideBeforeOrgUsers.size > 0 ? overrideBeforeOrgUsers : undefined,
        overrideBeforeSpaceUsers:
          overrideBeforeSpaceUsers.size > 0 ? overrideBeforeSpaceUsers : undefined,
      });
    },
  );

  registerDbHook(
    'resourceBindingReconcile:entitlement',
    'Entitlement',
    HookTiming.after,
    ALL_MUTATION_ACTIONS,
    async (options: HookOptions) => {
      const changedEntitlements: Entitlement[] = [];
      for (const { previous } of changedPairs(options)) {
        if (!previous?.id || previous.deletedAt != null) continue;
        if (previous.targetModel !== 'OrganizationUser' && previous.targetModel !== 'SpaceUser') {
          continue;
        }
        changedEntitlements.push(previous as Entitlement);
      }
      if (changedEntitlements.length === 0) return;

      const userIds = uniq(
        changedEntitlements.map((e) => e.targetUserId).filter((id): id is string => Boolean(id)),
      );
      if (userIds.length === 0) return;

      const ownerFilters: Prisma.ResourceBindingWhereInput[] = [
        { ownerModel: 'User', userId: { in: userIds } },
      ];
      for (const ent of changedEntitlements) {
        if (
          ent.targetModel === 'OrganizationUser' &&
          ent.targetOrganizationId &&
          ent.targetUserId
        ) {
          ownerFilters.push({
            ownerModel: 'OrganizationUser',
            organizationId: ent.targetOrganizationId,
            userId: ent.targetUserId,
          });
        } else if (
          ent.targetModel === 'SpaceUser' &&
          ent.targetOrganizationId &&
          ent.targetSpaceId &&
          ent.targetUserId
        ) {
          ownerFilters.push({
            ownerModel: 'SpaceUser',
            organizationId: ent.targetOrganizationId,
            spaceId: ent.targetSpaceId,
            userId: ent.targetUserId,
          });
        }
      }

      const bindings = await db.withoutDeleted(() =>
        db.resourceBinding.findMany({
          where: {
            sourceModel: 'Artifact',
            sourceArtifactId: { not: null },
            OR: ownerFilters,
          },
        }),
      );
      if (bindings.length === 0) return;

      const [activeOrgUsers, activeSpaceUsers] = await db.withoutDeleted(() =>
        Promise.all([
          db.organizationUser.findMany({
            where: { userId: { in: userIds }, organization: {} },
            include: includeTargetEntitlements('OrganizationUser'),
          }),
          db.spaceUser.findMany({
            where: { userId: { in: userIds }, space: {} },
            include: includeTargetEntitlements('SpaceUser'),
          }),
        ]),
      );

      // why: when an OrganizationUser / SpaceUser seat is itself being tombstoned, memberSelfGrant
      // tombstones its self-grant Entitlement BEFORE resourceBindingReconcile:member runs. Skip
      // entitlements whose target seat is already soft-deleted so :member handles the seat removal.
      const liveOrgSeatKeys = new Set(
        activeOrgUsers.map((seat) => `${seat.organizationId}:${seat.userId}`),
      );
      const liveSpaceSeatKeys = new Set(
        activeSpaceUsers.map((seat) => `${seat.organizationId}:${seat.spaceId}:${seat.userId}`),
      );
      const liveSeatEntitlements = changedEntitlements.filter((ent) => {
        if (
          ent.targetModel === 'OrganizationUser' &&
          ent.targetOrganizationId &&
          ent.targetUserId
        ) {
          return liveOrgSeatKeys.has(`${ent.targetOrganizationId}:${ent.targetUserId}`);
        }
        if (
          ent.targetModel === 'SpaceUser' &&
          ent.targetOrganizationId &&
          ent.targetSpaceId &&
          ent.targetUserId
        ) {
          return liveSpaceSeatKeys.has(
            `${ent.targetOrganizationId}:${ent.targetSpaceId}:${ent.targetUserId}`,
          );
        }
        return false;
      });
      if (liveSeatEntitlements.length === 0) return;

      const orgEntsByKey = new Map<string, Entitlement[]>();
      const spaceEntsByKey = new Map<string, Entitlement[]>();
      for (const ent of liveSeatEntitlements) {
        if (
          ent.targetModel === 'OrganizationUser' &&
          ent.targetOrganizationId &&
          ent.targetUserId
        ) {
          const key = `${ent.targetOrganizationId}:${ent.targetUserId}`;
          orgEntsByKey.set(key, [...(orgEntsByKey.get(key) ?? []), ent]);
        } else if (
          ent.targetModel === 'SpaceUser' &&
          ent.targetOrganizationId &&
          ent.targetSpaceId &&
          ent.targetUserId
        ) {
          const key = `${ent.targetOrganizationId}:${ent.targetSpaceId}:${ent.targetUserId}`;
          spaceEntsByKey.set(key, [...(spaceEntsByKey.get(key) ?? []), ent]);
        }
      }

      const overrideBeforeOrgUsers = new Map<string, OrganizationUserWithEntitlements>();
      const overrideBeforeSpaceUsers = new Map<string, SpaceUserWithEntitlements>();

      const beforeOrgUsers = activeOrgUsers.map((seat) => {
        const key = `${seat.organizationId}:${seat.userId}`;
        const restored = orgEntsByKey.get(key);
        if (!restored) return seat;
        const updated = {
          ...seat,
          targetEntitlements: withRestoredEntitlements(seat.targetEntitlements, restored),
        };
        overrideBeforeOrgUsers.set(key, updated);
        return updated;
      });
      const beforeSpaceUsers = activeSpaceUsers.map((seat) => {
        const key = `${seat.organizationId}:${seat.spaceId}:${seat.userId}`;
        const restored = spaceEntsByKey.get(key);
        if (!restored) return seat;
        const updated = {
          ...seat,
          targetEntitlements: withRestoredEntitlements(seat.targetEntitlements, restored),
        };
        overrideBeforeSpaceUsers.set(key, updated);
        return updated;
      });

      const beforeOrgByUser = groupBy(beforeOrgUsers, (row) => row.userId);
      const beforeSpaceByUser = groupBy(beforeSpaceUsers, (row) => row.userId);
      const overrideBeforeMemberships = new Map<string, OwnerMemberships>();
      for (const userId of userIds) {
        overrideBeforeMemberships.set(userId, {
          organizationUsers: beforeOrgByUser[userId] ?? [],
          spaceUsers: beforeSpaceByUser[userId] ?? [],
        });
      }

      const artifactIds = filterUnsuppressedArtifactIds(
        uniq(bindings.map((b) => b.sourceArtifactId!).filter(Boolean)),
      );
      const snapshot = await captureBindingsBeforeChange(artifactIds, { onlyBindings: bindings });
      await reconcileCapturedBindings(snapshot, {
        overrideBeforeMemberships,
        overrideBeforeOrgUsers:
          overrideBeforeOrgUsers.size > 0 ? overrideBeforeOrgUsers : undefined,
        overrideBeforeSpaceUsers:
          overrideBeforeSpaceUsers.size > 0 ? overrideBeforeSpaceUsers : undefined,
      });
    },
  );
};
