/**
 * @atlas
 * @kind service
 * @partOf feature:files, primitive:authz
 * @uses infrastructure:prisma
 */
import { db, type HydratedRecord, hydrateMany } from '@template/db';
import type {
  Artifact,
  ArtifactPermission,
  ResourceBinding,
} from '@template/db/generated/client/client';
import { isContainerKind } from '@template/shared/artifact';
import { uniq } from 'es-toolkit';

export type HydratedEffectiveRow = HydratedRecord & {
  artifactId?: string;
  artifactPermissionId?: string;
  artifactPermission?: HydratedRecord | null;
};

export type CapturedBindingSnapshot = {
  artifactIds: string[];
  bindings: ResourceBinding[];
  sourcesBefore: Map<string, Artifact>;
  hydratedBefore: Map<string, HydratedRecord>;
  folderSubtreeBefore: Map<string, HydratedRecord>;
  folderSubtreeHydrated: boolean;
  restorePermissions?: Map<string, Partial<ArtifactPermission>>;
};

export type CaptureBindingsOptions = {
  onlyBindings?: ResourceBinding[];
  /** Previous (pre-mutation) ArtifactPermission rows to restore into the hydrated `before` state. */
  restorePermissions?: Map<string, Partial<ArtifactPermission>>;
  /** Include just-soft-deleted source Artifacts (overlaying `deletedAt: null` for `before` checks). */
  includeDeletedSources?: boolean;
  /** Defer folder descendant hydration until `applyBindingReconciliation` confirms a folder needs copying. */
  skipFolderSubtree?: boolean;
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

export const hydrateArtifactsForReconcile = async (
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

  // why: when the source Artifact is already soft-deleted in Postgres (`includeDeletedSources: true`),
  // `hydrateMany('artifact', ...)` runs `db.withoutDeleted(() => db.artifact.findMany(...))`, which
  // misses the row whenever Redis cache is cold and leaves `artifactEffectivePermissions` empty.
  // Load and hydrate live ArtifactEffectivePermission rows directly so before-access is cache-independent.
  const deletedSourceEffectiveByArtifact = new Map<string, HydratedEffectiveRow[]>();
  if (options?.includeDeletedSources) {
    const artifactIds = artifacts.map((artifact) => artifact.id);
    const liveEffective = await db.withoutDeleted(() =>
      db.artifactEffectivePermission.findMany({
        where: { artifactId: { in: artifactIds }, artifactPermission: {} },
        include: { artifactPermission: true },
      }),
    );
    const uniquePerms = new Map<string, ArtifactPermission>();
    for (const row of liveEffective) {
      if (row.artifactPermission && !uniquePerms.has(row.artifactPermission.id)) {
        uniquePerms.set(row.artifactPermission.id, row.artifactPermission);
      }
    }
    const permList = [...uniquePerms.values()];
    const hydratedPerms =
      permList.length > 0
        ? await db.withoutDeleted(() => hydrateMany('artifactPermission', permList))
        : [];
    const hydratedPermById = new Map<string, HydratedRecord>();
    for (let i = 0; i < permList.length; i++) {
      const record = hydratedPerms[i];
      if (record) hydratedPermById.set(permList[i]!.id, record);
    }
    for (const row of liveEffective) {
      const perm = hydratedPermById.get(row.artifactPermissionId);
      if (!perm) continue;
      const list = deletedSourceEffectiveByArtifact.get(row.artifactId) ?? [];
      list.push({
        id: row.id,
        artifactId: row.artifactId,
        artifactPermissionId: row.artifactPermissionId,
        artifactPermission: perm,
      });
      deletedSourceEffectiveByArtifact.set(row.artifactId, list);
    }
  }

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
      ? {
          ...record,
          deletedAt: null,
          artifactEffectivePermissions: deletedSourceEffectiveByArtifact.get(artifact.id) ?? [],
        }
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

export const hydrateFolderSubtreeForReconcile = async (
  folderIds: string[],
  restorePermissions?: Map<string, Partial<ArtifactPermission>>,
): Promise<Map<string, HydratedRecord>> => {
  if (folderIds.length === 0) return new Map();
  const descendantEdges = await db.withoutDeleted(() =>
    db.artifactAncestor.findMany({
      where: { ancestorArtifactId: { in: uniq(folderIds) } },
      select: { artifactId: true },
    }),
  );
  const descendantIds = uniq(descendantEdges.map((edge) => edge.artifactId));
  if (descendantIds.length === 0) return new Map();

  const descendants = await db.withoutDeleted(() =>
    db.artifact.findMany({ where: { id: { in: descendantIds } } }),
  );
  return hydrateArtifactsForReconcile(descendants, { restorePermissions });
};

/**
 * Captures all not-deleted Artifact bindings on `artifactIds` plus their hydrated `before` state
 * (and folder descendant subtrees unless deferred) before a mutation clears effective rows.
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
  const hydratedBefore = await hydrateArtifactsForReconcile(sources, options);

  const folderIds = sources.filter((s) => isContainerKind(s.kind)).map((s) => s.id);
  const folderSubtreeHydrated = !options?.skipFolderSubtree || folderIds.length === 0;
  const folderSubtreeBefore =
    !options?.skipFolderSubtree && folderIds.length > 0
      ? await hydrateFolderSubtreeForReconcile(folderIds, options?.restorePermissions)
      : new Map<string, HydratedRecord>();

  return {
    artifactIds: boundArtifactIds,
    bindings,
    sourcesBefore,
    hydratedBefore,
    folderSubtreeBefore,
    folderSubtreeHydrated,
    restorePermissions: options?.restorePermissions,
  };
};
