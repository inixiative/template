/**
 * @atlas
 * @kind service
 * @partOf feature:files, primitive:authz
 * @uses infrastructure:prisma, mutex
 */
import { db, type HydratedRecord, hydrateMany } from '@template/db';
import type {
  Artifact,
  ArtifactPermission,
  ResourceBinding,
} from '@template/db/generated/client/client';
import { ArtifactKind, FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { defaultClockBridgeData } from '@template/permissions/rebac/actorBridgeData';
import { artifactMinimumReadableVersion } from '@template/permissions/rebac/artifactAccess';
import { isContainerKind } from '@template/shared/artifact';
import { uniq } from 'es-toolkit';
import { queueCacheClear } from '#/hooks/cache/queueCacheClear';
import {
  fetchOwnerRootArtifact,
  type OwnedArtifact,
  ownerColumns,
  sameArtifactOwner,
  withArtifactOwnersLock,
} from '#/modules/artifact/services/artifactOwner';
import { copyArtifactInto } from '#/modules/artifact/services/copyArtifact';
import {
  fetchOwnerPermixMap,
  type OwnerMemberships,
  ownerMapKey,
} from '#/modules/resourceBinding/services/fetchOwnerPermix';
import { resolvePreserveOnRevokeMap } from '#/modules/resourceBinding/services/resolvePreserveOnRevoke';

export type BindingReconcileOutcome =
  | { action: 'keep' }
  | { action: 'preserve'; fromVersion: number }
  | { action: 'drop' };

export type PlannedBindingReconcile = {
  binding: ResourceBinding;
  source: Artifact;
  ownerPermix: Permix;
  outcome: BindingReconcileOutcome;
};

export type CapturedBindingSnapshot = {
  artifactIds: string[];
  bindings: ResourceBinding[];
  sourcesBefore: Map<string, Artifact>;
  hydratedBefore: Map<string, HydratedRecord>;
  folderSubtreeBefore: Map<string, HydratedRecord>;
};

export type CaptureBindingsOptions = {
  onlyBindings?: ResourceBinding[];
  /** Previous (pre-mutation) ArtifactPermission rows to restore into the hydrated `before` state. */
  restorePermissions?: Map<string, Partial<ArtifactPermission>>;
  /** Include just-soft-deleted source Artifacts (overlaying `deletedAt: null` for `before` checks). */
  includeDeletedSources?: boolean;
};

type HydratedEffectiveRow = HydratedRecord & {
  artifactId?: string;
  artifactPermissionId?: string;
  artifactPermission?: HydratedRecord | null;
};

const hydrateRestoredPermissions = async (
  restorePermissions: Map<string, Partial<ArtifactPermission>>,
): Promise<Map<string, HydratedRecord>> => {
  const liveBefore = [...restorePermissions.values()].filter((perm): perm is ArtifactPermission =>
    Boolean(perm.id && perm.deletedAt == null),
  );
  if (liveBefore.length === 0) return new Map();

  const hydrated = await db.withoutDeleted(() =>
    hydrateMany(
      'artifactPermission',
      liveBefore.map((perm) => ({ ...perm, deletedAt: null })),
    ),
  );
  const byId = new Map<string, HydratedRecord>();
  const missingRelIds: string[] = [];

  for (let i = 0; i < liveBefore.length; i++) {
    const perm = liveBefore[i]!;
    const record = hydrated[i];
    if (!record) continue;
    const restored: HydratedRecord = {
      ...record,
      deletedAt: null,
      role: perm.role,
      fromVersion: perm.fromVersion,
      expiresAt: perm.expiresAt,
    };
    byId.set(perm.id, restored);
    if (
      perm.granteeModel === 'CustomerRelationship' &&
      perm.granteeCustomerRelationshipId &&
      !restored.granteeCustomerRelationship
    ) {
      missingRelIds.push(perm.granteeCustomerRelationshipId);
    }
  }

  // If the CustomerRelationship itself was just soft-deleted (cascading this ArtifactPermission),
  // hydrate the relationship with deletedAt cleared so the pre-delete check sees its parties.
  if (missingRelIds.length > 0) {
    const deletedRels = await db.withDeleted(() =>
      db.customerRelationship.findMany({ where: { id: { in: uniq(missingRelIds) } } }),
    );
    if (deletedRels.length > 0) {
      const hydratedRels = await db.withoutDeleted(() =>
        hydrateMany(
          'customerRelationship',
          deletedRels.map((rel) => ({ ...rel, deletedAt: null })),
        ),
      );
      const relById = new Map<string, HydratedRecord>();
      for (let i = 0; i < deletedRels.length; i++) {
        const record = hydratedRels[i];
        if (record) relById.set(deletedRels[i]!.id, { ...record, deletedAt: null });
      }
      for (const perm of liveBefore) {
        if (perm.granteeModel !== 'CustomerRelationship' || !perm.granteeCustomerRelationshipId) {
          continue;
        }
        const entry = byId.get(perm.id);
        const rel = relById.get(perm.granteeCustomerRelationshipId);
        if (entry && rel) entry.granteeCustomerRelationship = rel;
      }
    }
  }

  return byId;
};

const hydrateMapById = async (
  artifacts: Artifact[],
  options?: CaptureBindingsOptions,
): Promise<Map<string, HydratedRecord>> => {
  if (artifacts.length === 0) return new Map();
  const baseArtifacts = options?.includeDeletedSources
    ? artifacts.map((artifact) => ({ ...artifact, deletedAt: null }))
    : artifacts;
  const hydrated = await db.withoutDeleted(() => hydrateMany('artifact', baseArtifacts));

  const restoredPermById =
    options?.restorePermissions && options.restorePermissions.size > 0
      ? await hydrateRestoredPermissions(options.restorePermissions)
      : new Map<string, HydratedRecord>();

  const restoredEffectiveByArtifact = new Map<string, HydratedEffectiveRow[]>();
  if (restoredPermById.size > 0) {
    const artifactIds = artifacts.map((artifact) => artifact.id);
    const effectiveRows = await db.withoutDeleted(() =>
      db.artifactEffectivePermission.findMany({
        where: {
          artifactId: { in: artifactIds },
          artifactPermissionId: { in: [...restoredPermById.keys()] },
        },
        select: { id: true, artifactId: true, artifactPermissionId: true },
      }),
    );
    for (const row of effectiveRows) {
      const perm = restoredPermById.get(row.artifactPermissionId);
      if (!perm) continue;
      const list = restoredEffectiveByArtifact.get(row.artifactId) ?? [];
      list.push({
        id: row.id,
        artifactId: row.artifactId,
        artifactPermissionId: row.artifactPermissionId,
        artifactPermission: perm,
      });
      restoredEffectiveByArtifact.set(row.artifactId, list);
    }
  }

  const map = new Map<string, HydratedRecord>();
  for (let i = 0; i < artifacts.length; i++) {
    const artifact = artifacts[i]!;
    const record = hydrated[i];
    if (!record) continue;
    const restored: HydratedRecord = options?.includeDeletedSources
      ? { ...record, deletedAt: null }
      : { ...record };

    if (options?.restorePermissions && options.restorePermissions.size > 0) {
      const existing = Array.isArray(restored.artifactEffectivePermissions)
        ? (restored.artifactEffectivePermissions as HydratedEffectiveRow[]).filter((item) => {
            const permId = String(item.artifactPermissionId ?? item.artifactPermission?.id ?? '');
            return !options.restorePermissions!.has(permId);
          })
        : [];
      const injected = restoredEffectiveByArtifact.get(artifact.id) ?? [];
      restored.artifactEffectivePermissions = [...existing, ...injected];
    }

    map.set(artifact.id, restored);
  }
  return map;
};

/**
 * Captures all not-deleted Artifact bindings on `artifactIds` plus their hydrated `before` state
 * (and folder descendant subtrees) before a tree/permission/delete mutation clears effective rows.
 * Returns `null` immediately when no bindings reference any of `artifactIds`.
 */
export const captureBindingsBeforeChange = async (
  artifactIds: string[],
  options?: CaptureBindingsOptions,
): Promise<CapturedBindingSnapshot | null> => {
  const uniqueIds = uniq(artifactIds);
  if (uniqueIds.length === 0) return null;

  const bindings =
    options?.onlyBindings ??
    (await db.withoutDeleted(() =>
      db.resourceBinding.findMany({
        where: { sourceModel: 'Artifact', sourceArtifactId: { in: uniqueIds } },
      }),
    ));
  if (bindings.length === 0) return null;

  const boundArtifactIds = uniq(bindings.map((b) => b.sourceArtifactId!).filter(Boolean));
  const sources = options?.includeDeletedSources
    ? await db.withDeleted(() => db.artifact.findMany({ where: { id: { in: boundArtifactIds } } }))
    : await db.withoutDeleted(() =>
        db.artifact.findMany({ where: { id: { in: boundArtifactIds } } }),
      );
  if (sources.length === 0) return null;

  const sourcesBefore = new Map(sources.map((artifact) => [artifact.id, artifact]));
  const hydratedBefore = await hydrateMapById(sources, options);

  const folderIds = sources.filter((s) => isContainerKind(s.kind)).map((s) => s.id);
  let folderSubtreeBefore = new Map<string, HydratedRecord>();
  if (folderIds.length > 0) {
    const descendantEdges = await db.withoutDeleted(() =>
      db.artifactAncestor.findMany({
        where: { ancestorArtifactId: { in: folderIds } },
        select: { artifactId: true },
      }),
    );
    const descendantIds = uniq(descendantEdges.map((edge) => edge.artifactId));
    if (descendantIds.length > 0) {
      const descendants = await db.withoutDeleted(() =>
        db.artifact.findMany({ where: { id: { in: descendantIds } } }),
      );
      folderSubtreeBefore = await hydrateMapById(descendants, {
        restorePermissions: options?.restorePermissions,
      });
    }
  }

  return {
    artifactIds: boundArtifactIds,
    bindings,
    sourcesBefore,
    hydratedBefore,
    folderSubtreeBefore,
  };
};

const fetchLatestActiveVersions = async (
  fileIds: string[],
  confirmedAtLte?: Date,
): Promise<Map<string, number>> => {
  if (fileIds.length === 0) return new Map();
  const rows = await db.withoutDeleted(() =>
    db.fileVersion.findMany({
      where: {
        artifactId: { in: fileIds },
        status: FileVersionStatus.active,
        ...(confirmedAtLte
          ? {
              OR: [
                { confirmedAt: { lte: confirmedAtLte } },
                { confirmedAt: null, createdAt: { lte: confirmedAtLte } },
              ],
            }
          : {}),
      },
      select: { artifactId: true, version: true },
      orderBy: { version: 'desc' },
    }),
  );
  const latestByArtifact = new Map<string, number>();
  for (const row of rows) {
    if (!latestByArtifact.has(row.artifactId)) latestByArtifact.set(row.artifactId, row.version);
  }
  return latestByArtifact;
};

export type PlanReconcileOptions = {
  beforeAt?: Date;
  afterAt?: Date;
  cutoffAt?: Date;
  overrideBeforeMemberships?: Map<string, OwnerMemberships>;
};

export const planBindingReconciliation = async (
  snapshot: CapturedBindingSnapshot,
  options: PlanReconcileOptions = {},
): Promise<PlannedBindingReconcile[]> => {
  // why: mark bound artifacts dirty in the txn cache overlay so hydrateMany reads live post-mutation
  // effective permissions and access even before syncPermissionDescendants/syncArtifactAncestors runs.
  if (db.isInTxn()) {
    await queueCacheClear(
      'Artifact',
      snapshot.artifactIds.map((id) => ({ id })),
    );
  }
  const afterSources = await db.withoutDeleted(() =>
    db.artifact.findMany({ where: { id: { in: snapshot.artifactIds } } }),
  );
  const afterSourceById = new Map(afterSources.map((artifact) => [artifact.id, artifact]));
  const rawHydratedAfter = await hydrateMapById(afterSources);
  // why: resourceBindingReconcile:permission runs before softDeleteCascade / syncPermissionDescendants
  // remove ArtifactEffectivePermission join rows, so strip entries whose ArtifactPermission is already tombstoned.
  const hydratedAfter = new Map<string, HydratedRecord>();
  for (const [id, record] of rawHydratedAfter) {
    const cleaned: HydratedRecord = { ...record };
    if (Array.isArray(cleaned.artifactEffectivePermissions)) {
      cleaned.artifactEffectivePermissions = (
        cleaned.artifactEffectivePermissions as HydratedEffectiveRow[]
      ).filter(
        (item) => item.artifactPermission != null && item.artifactPermission.deletedAt == null,
      );
    }
    hydratedAfter.set(id, cleaned);
  }

  const fileIds = [...snapshot.sourcesBefore.values()]
    .filter((source) => source.kind === ArtifactKind.file)
    .map((source) => source.id);

  const [latestNow, latestAtCutoff, beforePermixes, afterPermixes, policies] = await Promise.all([
    fetchLatestActiveVersions(fileIds),
    options.cutoffAt ? fetchLatestActiveVersions(fileIds, options.cutoffAt) : Promise.resolve(null),
    fetchOwnerPermixMap(snapshot.bindings, {
      overrideUserMemberships: options.overrideBeforeMemberships,
    }),
    options.overrideBeforeMemberships
      ? fetchOwnerPermixMap(snapshot.bindings)
      : Promise.resolve(null),
    resolvePreserveOnRevokeMap(snapshot.bindings),
  ]);

  const resolvedAfterPermixes = afterPermixes ?? beforePermixes;
  const beforeBridge = options.beforeAt ? defaultClockBridgeData(options.beforeAt) : undefined;
  const afterBridge = options.afterAt ? defaultClockBridgeData(options.afterAt) : undefined;

  const plan: PlannedBindingReconcile[] = [];
  for (const binding of snapshot.bindings) {
    const sourceId = binding.sourceArtifactId;
    if (!sourceId) continue;
    const source = snapshot.sourcesBefore.get(sourceId);
    if (!source) continue;

    // Same-owner bindings never copy-on-revoke (same-owner delete stamps sourceDeletedAt instead).
    // Check the post-change owner when the artifact still exists so ownership transfer still cuts the old owner.
    const ownerForSameCheck = afterSourceById.get(sourceId) ?? source;
    if (sameArtifactOwner(ownerForSameCheck, binding)) continue;

    const ownerKey = ownerMapKey(binding);
    const beforePermix = beforePermixes.get(ownerKey);
    const afterPermix = resolvedAfterPermixes.get(ownerKey);
    if (!beforePermix || !afterPermix) continue;

    const beforeHydrated = snapshot.hydratedBefore.get(sourceId);
    const afterHydrated = hydratedAfter.get(sourceId);
    const beforeFloor = beforeHydrated
      ? artifactMinimumReadableVersion(beforePermix, beforeHydrated, beforeBridge)
      : null;
    const afterFloor = afterHydrated
      ? artifactMinimumReadableVersion(afterPermix, afterHydrated, afterBridge)
      : null;

    const latestVersionNow = latestNow.get(sourceId);
    const stillReadable =
      afterFloor !== null &&
      (source.kind !== ArtifactKind.file ||
        latestVersionNow === undefined ||
        latestVersionNow >= afterFloor);

    if (stillReadable) {
      plan.push({ binding, source, ownerPermix: beforePermix, outcome: { action: 'keep' } });
      continue;
    }

    const policy = policies.get(binding.id) ?? 'preserve';
    if (policy === 'none' || beforeFloor === null) {
      plan.push({ binding, source, ownerPermix: beforePermix, outcome: { action: 'drop' } });
      continue;
    }

    if (source.kind === ArtifactKind.file) {
      const latestEligible = (latestAtCutoff ?? latestNow).get(sourceId);
      if (latestEligible === undefined || latestEligible < beforeFloor) {
        plan.push({ binding, source, ownerPermix: beforePermix, outcome: { action: 'drop' } });
        continue;
      }
    }

    plan.push({
      binding,
      source,
      ownerPermix: beforePermix,
      outcome: { action: 'preserve', fromVersion: beforeFloor },
    });
  }

  return plan;
};

export const applyBindingReconciliation = async (
  plan: PlannedBindingReconcile[],
  snapshot: CapturedBindingSnapshot,
  options: { cutoffAt?: Date; beforeAt?: Date } = {},
): Promise<{ preserved: number; dropped: number }> => {
  const toDrop = plan.filter((entry) => entry.outcome.action === 'drop');
  const toPreserve = plan.filter(
    (
      entry,
    ): entry is PlannedBindingReconcile & {
      outcome: { action: 'preserve'; fromVersion: number };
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
    // why: inside an active txn (e.g. artifactDelete / permissionDelete), the source owner's lock
    // is already held by the caller and withOwnerLock is not re-entrant; only lock binding owners.
    const sourceOwnerKeys = new Set(toPreserve.map((entry) => ownerMapKey(entry.source)));
    const lockOwners: OwnedArtifact[] = db.isInTxn()
      ? toPreserve
          .map((entry) => entry.binding)
          .filter((binding) => !sourceOwnerKeys.has(ownerMapKey(binding)))
      : [...toPreserve.map((entry) => entry.source), ...toPreserve.map((entry) => entry.binding)];
    const beforeBridge = options.beforeAt ? defaultClockBridgeData(options.beforeAt) : undefined;

    await withArtifactOwnersLock(lockOwners, () =>
      db.txn(async () => {
        const liveBindings = await db.resourceBinding.findMany({
          where: { id: { in: toPreserve.map((entry) => entry.binding.id) } },
          select: { id: true, sourceArtifactId: true },
        });
        const liveById = new Map(liveBindings.map((row) => [row.id, row]));

        // Deduplicate copies per (owner, source, fromVersion) when an owner has multiple bindings (e.g. logo + banner).
        const copyGroups = new Map<
          string,
          {
            owner: OwnedArtifact;
            source: Artifact;
            ownerPermix: Permix;
            fromVersion: number;
            bindingIds: string[];
          }
        >();

        for (const entry of toPreserve) {
          const live = liveById.get(entry.binding.id);
          if (!live || live.sourceArtifactId !== entry.source.id) continue;
          const groupKey = `${ownerMapKey(entry.binding)}:${entry.source.id}:${entry.outcome.fromVersion}`;
          const group = copyGroups.get(groupKey) ?? {
            owner: ownerColumns(entry.binding),
            source: entry.source,
            ownerPermix: entry.ownerPermix,
            fromVersion: entry.outcome.fromVersion,
            bindingIds: [],
          };
          group.bindingIds.push(entry.binding.id);
          copyGroups.set(groupKey, group);
        }

        for (const group of copyGroups.values()) {
          const targetRoot = await fetchOwnerRootArtifact(group.owner);
          const copy = await copyArtifactInto(group.source, targetRoot, {
            minimumReadableVersion: group.fromVersion,
            confirmedAtLte: options.cutoffAt,
            includeHistory: true,
            recursive: isContainerKind(group.source.kind)
              ? {
                  permix: group.ownerPermix,
                  bridgeData: beforeBridge,
                  hydratedById: snapshot.folderSubtreeBefore,
                }
              : undefined,
          });
          await db.resourceBinding.updateManyAndReturn({
            where: { id: { in: group.bindingIds } },
            data: { sourceArtifactId: copy.id, sourceDeletedAt: null },
          });
          preserved += group.bindingIds.length;
        }
      }),
    );
  }

  return { preserved, dropped };
};

export const reconcileCapturedBindings = async (
  snapshot: CapturedBindingSnapshot | null,
  options: PlanReconcileOptions = {},
): Promise<{ preserved: number; dropped: number }> => {
  if (!snapshot) return { preserved: 0, dropped: 0 };
  const plan = await planBindingReconciliation(snapshot, options);
  return applyBindingReconciliation(plan, snapshot, {
    cutoffAt: options.cutoffAt,
    beforeAt: options.beforeAt,
  });
};

/**
 * Reconciles active ResourceBindings whose backing ArtifactPermission has expired (`expiresAt <= now`).
 * Called both by the periodic expiry cron job (globally) and by confirmFileVersion / revertFileVersion
 * (for one artifact right before a new active version is promoted so v2+ never leaks).
 */
export const reconcileExpiredArtifactBindings = async (options?: {
  artifactIds?: string[];
  now?: Date;
}): Promise<{ preserved: number; dropped: number }> => {
  const now = options?.now ?? new Date();
  const expiredRows = await db.withoutDeleted(() =>
    db.artifactEffectivePermission.findMany({
      where: {
        ...(options?.artifactIds ? { artifactId: { in: uniq(options.artifactIds) } } : {}),
        artifactPermission: { expiresAt: { lte: now } },
        artifact: { resourceBindings: { some: {} } },
      },
      select: {
        artifactId: true,
        artifactPermission: { select: { expiresAt: true } },
      },
    }),
  );

  if (expiredRows.length === 0) return { preserved: 0, dropped: 0 };

  const artifactIdsByCutoffMs = new Map<number, Set<string>>();
  for (const row of expiredRows) {
    const expiresAt = row.artifactPermission.expiresAt;
    if (!expiresAt) continue;
    const ms = expiresAt.getTime();
    const set = artifactIdsByCutoffMs.get(ms) ?? new Set<string>();
    set.add(row.artifactId);
    artifactIdsByCutoffMs.set(ms, set);
  }

  let preserved = 0;
  let dropped = 0;
  const sortedCutoffs = [...artifactIdsByCutoffMs.entries()].sort(([a], [b]) => a - b);
  for (const [cutoffMs, ids] of sortedCutoffs) {
    const cutoffAt = new Date(cutoffMs);
    const beforeAt = new Date(cutoffMs - 1);
    const snapshot = await captureBindingsBeforeChange([...ids]);
    const result = await reconcileCapturedBindings(snapshot, {
      beforeAt,
      afterAt: now,
      cutoffAt,
    });
    preserved += result.preserved;
    dropped += result.dropped;
  }
  return { preserved, dropped };
};
