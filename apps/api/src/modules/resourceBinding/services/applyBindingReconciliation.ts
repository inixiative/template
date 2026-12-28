/**
 * @atlas
 * @kind service
 * @partOf feature:files, primitive:authz
 * @uses infrastructure:prisma, mutex
 */
import { db } from '@template/db';
import type { Artifact } from '@template/db/generated/client/client';
import type { Permix } from '@template/permissions/client';
import { defaultClockBridgeData } from '@template/permissions/rebac/actorBridgeData';
import { isContainerKind } from '@template/shared/artifact';
import {
  fetchOwnerRootArtifact,
  type OwnedArtifact,
  ownerColumns,
  withArtifactOwnersLock,
} from '#/modules/artifact/services/artifactOwner';
import { copyArtifactInto } from '#/modules/artifact/services/copyArtifact';
import {
  type CapturedBindingSnapshot,
  hydrateFolderSubtreeForReconcile,
} from '#/modules/resourceBinding/services/captureBindingSnapshot';
import { ownerMapKey } from '#/modules/resourceBinding/services/fetchOwnerPermix';
import {
  type PlannedBindingReconcile,
  type PlanReconcileOptions,
  planBindingReconciliation,
} from '#/modules/resourceBinding/services/planBindingReconciliation';

export type ApplyReconcileOptions = {
  /** Pre-created copy per owner key (e.g. `transferArtifact` retained copy) to reuse instead of cloning twice. */
  preExistingCopyByOwner?: Map<string, Artifact>;
};

export const applyBindingReconciliation = async (
  plan: PlannedBindingReconcile[],
  snapshot: CapturedBindingSnapshot,
  options: ApplyReconcileOptions = {},
): Promise<{ preserved: number; dropped: number }> => {
  const toDrop = plan.filter((entry) => entry.outcome.action === 'drop');
  const toPreserve = plan.filter(
    (
      entry,
    ): entry is PlannedBindingReconcile & {
      outcome: { action: 'preserve'; fromVersion: number; cutoffAt?: Date; beforeAt?: Date };
    } => entry.outcome.action === 'preserve',
  );

  if (toDrop.length === 0 && toPreserve.length === 0) return { preserved: 0, dropped: 0 };

  let dropped = 0;
  let preserved = 0;

  if (toDrop.length > 0) {
    const dropIds = toDrop.map((entry) => entry.binding.id);
    const removed = await db.resourceBinding.updateManyAndReturn({
      where: { id: { in: dropIds } },
      data: { deletedAt: new Date() },
    });
    dropped = removed.length;
  }

  if (toPreserve.length > 0) {
    const containerIds = toPreserve
      .filter((entry) => isContainerKind(entry.source.kind))
      .map((entry) => entry.source.id);
    const folderSubtreeBefore =
      containerIds.length > 0 && !snapshot.folderSubtreeHydrated
        ? await hydrateFolderSubtreeForReconcile(containerIds, snapshot.restorePermissions)
        : snapshot.folderSubtreeBefore;

    const applyPreserves = async () => {
      const liveBindings = await db.resourceBinding.findMany({
        where: { id: { in: toPreserve.map((entry) => entry.binding.id) } },
        select: { id: true, sourceArtifactId: true },
      });
      const liveById = new Map(liveBindings.map((row) => [row.id, row]));

      // Deduplicate copies per (owner, source, fromVersion, cutoffAt) when an owner has multiple bindings.
      const copyGroups = new Map<
        string,
        {
          owner: OwnedArtifact;
          source: Artifact;
          ownerPermix: Permix;
          fromVersion: number;
          cutoffAt?: Date;
          beforeAt?: Date;
          bindingIds: string[];
        }
      >();

      for (const entry of toPreserve) {
        const live = liveById.get(entry.binding.id);
        if (!live || live.sourceArtifactId !== entry.source.id) continue;
        const cutoffKey = entry.outcome.cutoffAt?.getTime() ?? 'live';
        const groupKey = `${ownerMapKey(entry.binding)}:${entry.source.id}:${entry.outcome.fromVersion}:${cutoffKey}`;
        const group = copyGroups.get(groupKey) ?? {
          owner: ownerColumns(entry.binding),
          source: entry.source,
          ownerPermix: entry.ownerPermix,
          fromVersion: entry.outcome.fromVersion,
          cutoffAt: entry.outcome.cutoffAt,
          beforeAt: entry.outcome.beforeAt,
          bindingIds: [],
        };
        group.bindingIds.push(entry.binding.id);
        copyGroups.set(groupKey, group);
      }

      for (const group of copyGroups.values()) {
        const reusableCopy =
          group.fromVersion === 1 && !group.cutoffAt
            ? options.preExistingCopyByOwner?.get(ownerMapKey(group.owner))
            : undefined;
        let copy = reusableCopy;
        if (!copy) {
          const targetRoot = await fetchOwnerRootArtifact(group.owner);
          const beforeBridge = group.beforeAt ? defaultClockBridgeData(group.beforeAt) : undefined;
          copy = await copyArtifactInto(group.source, targetRoot, {
            minimumReadableVersion: group.fromVersion,
            confirmedAtLte: group.cutoffAt,
            includeHistory: true,
            recursive: isContainerKind(group.source.kind)
              ? {
                  permix: group.ownerPermix,
                  bridgeData: beforeBridge,
                  hydratedById: folderSubtreeBefore,
                }
              : undefined,
          });
        }
        await db.resourceBinding.updateManyAndReturn({
          where: { id: { in: group.bindingIds } },
          data: { sourceArtifactId: copy.id, sourceDeletedAt: null },
        });
        preserved += group.bindingIds.length;
      }
    };

    // why: outside a txn (cron, pre-lock version activation, download fallback), take sorted Redis
    // container locks BEFORE opening the Postgres txn. Inside an already-open hook txn, never take
    // new Redis locks after Postgres row locks (prevents AB-BA / Redis-vs-Postgres lock inversion);
    // inserting a brand-new UUIDv7 copy at targetRoot cannot cycle containers.
    if (db.isInTxn()) {
      await applyPreserves();
    } else {
      const lockOwners: OwnedArtifact[] = [
        ...toPreserve.map((entry) => entry.source),
        ...toPreserve.map((entry) => entry.binding),
      ];
      await withArtifactOwnersLock(lockOwners, () => db.txn(applyPreserves));
    }
  }

  return { preserved, dropped };
};

export const reconcileCapturedBindings = async (
  snapshot: CapturedBindingSnapshot | null,
  options: PlanReconcileOptions & ApplyReconcileOptions = {},
): Promise<{ preserved: number; dropped: number }> => {
  if (!snapshot) return { preserved: 0, dropped: 0 };
  const plan = await planBindingReconciliation(snapshot, options);
  return applyBindingReconciliation(plan, snapshot, {
    preExistingCopyByOwner: options.preExistingCopyByOwner,
  });
};
