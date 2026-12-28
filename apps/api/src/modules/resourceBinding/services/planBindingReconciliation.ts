/**
 * @atlas
 * @kind service
 * @partOf feature:files, primitive:authz
 * @uses infrastructure:prisma
 */
import {
  db,
  type HydratedRecord,
  type OrganizationUserWithEntitlements,
  type SpaceUserWithEntitlements,
} from '@template/db';
import type { Artifact, ResourceBinding } from '@template/db/generated/client/client';
import { ArtifactKind, FileVersionStatus } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { defaultClockBridgeData } from '@template/permissions/rebac/actorBridgeData';
import { artifactMinimumReadableVersion } from '@template/permissions/rebac/artifactAccess';
import { resourceBindingType } from '@template/shared/resourceBinding';
import { queueCacheClear } from '#/hooks/cache/queueCacheClear';
import { sameArtifactOwner } from '#/modules/artifact/services/artifactOwner';
import {
  type CapturedBindingSnapshot,
  type HydratedEffectiveRow,
  hydrateArtifactsForReconcile,
} from '#/modules/resourceBinding/services/captureBindingSnapshot';
import {
  fetchOwnerPermixMap,
  type OwnerMemberships,
  ownerMapKey,
} from '#/modules/resourceBinding/services/fetchOwnerPermix';
import { isBindingOwnerTombstoning } from '#/modules/resourceBinding/services/reconcileScope';
import { resolvePreserveOnRevokeMap } from '#/modules/resourceBinding/services/resolvePreserveOnRevoke';

export type BindingReconcileOutcome =
  | { action: 'keep' }
  | { action: 'preserve'; fromVersion: number; cutoffAt?: Date; beforeAt?: Date }
  | { action: 'drop' };

export type PlannedBindingReconcile = {
  binding: ResourceBinding;
  source: Artifact;
  ownerPermix: Permix;
  outcome: BindingReconcileOutcome;
};

export type PlanReconcileOptions = {
  beforeAt?: Date;
  afterAt?: Date;
  cutoffAt?: Date;
  /** Skip re-querying `after` state when no DB mutation occurred (e.g. time-based expiry reconciliation). */
  reuseBeforeAsAfter?: boolean;
  overrideBeforeMemberships?: Map<string, OwnerMemberships>;
  overrideBeforeOrgUsers?: Map<string, OrganizationUserWithEntitlements>;
  overrideBeforeSpaceUsers?: Map<string, SpaceUserWithEntitlements>;
};

type ActiveFileVersionSummary = {
  artifactId: string;
  version: number;
  contentType: string;
  confirmedAt: Date | null;
  createdAt: Date;
};

const fetchActiveFileVersions = async (
  fileIds: string[],
): Promise<Map<string, ActiveFileVersionSummary[]>> => {
  if (fileIds.length === 0) return new Map();
  const rows = await db.withoutDeleted(() =>
    db.fileVersion.findMany({
      where: { artifactId: { in: fileIds }, status: FileVersionStatus.active },
      select: {
        artifactId: true,
        version: true,
        contentType: true,
        confirmedAt: true,
        createdAt: true,
      },
      orderBy: { version: 'desc' },
    }),
  );
  const byArtifact = new Map<string, ActiveFileVersionSummary[]>();
  for (const row of rows) {
    const list = byArtifact.get(row.artifactId) ?? [];
    list.push(row);
    byArtifact.set(row.artifactId, list);
  }
  return byArtifact;
};

const matchesContentTypePrefix = (
  version: ActiveFileVersionSummary,
  contentTypePrefix?: string,
): boolean =>
  !contentTypePrefix ||
  version.contentType.toLowerCase().startsWith(contentTypePrefix.toLowerCase());

const isConfirmedBy = (version: ActiveFileVersionSummary, cutoffAt?: Date): boolean =>
  !cutoffAt || (version.confirmedAt ?? version.createdAt).getTime() <= cutoffAt.getTime();

const latestCompatibleVersion = (
  versions: ActiveFileVersionSummary[],
  contentTypePrefix?: string,
  cutoffAt?: Date,
): number | undefined =>
  versions.find((v) => matchesContentTypePrefix(v, contentTypePrefix) && isConfirmedBy(v, cutoffAt))
    ?.version;

const parseDateValue = (value: unknown): Date | null => {
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
};

/**
 * Finds the latest expired grant timestamp `T <= now` at which `ownerPermix` could still read
 * `hydratedBefore` (and at least one compatible active version for file artifacts).
 * Evaluating per binding avoids letting an unrelated earlier-expiring grant cut another owner's binding.
 */
export const findLatestExpiredCutoff = (
  ownerPermix: Permix,
  hydratedBefore: HydratedRecord,
  now: Date,
  fileContext?: {
    allVersions: ActiveFileVersionSummary[];
    contentTypePrefix?: string;
  },
): { cutoffAt: Date; beforeAt: Date; beforeFloor: number } | null => {
  const effectiveRows = Array.isArray(hydratedBefore.artifactEffectivePermissions)
    ? (hydratedBefore.artifactEffectivePermissions as HydratedEffectiveRow[])
    : [];

  const candidateMs = new Set<number>();
  for (const row of effectiveRows) {
    const expiresAt = parseDateValue(row.artifactPermission?.expiresAt);
    if (expiresAt && expiresAt.getTime() <= now.getTime()) {
      candidateMs.add(expiresAt.getTime());
    }
  }
  if (candidateMs.size === 0) return null;

  const sortedDesc = [...candidateMs].sort((a, b) => b - a);
  for (const ms of sortedDesc) {
    const cutoffAt = new Date(ms);
    const beforeAt = new Date(ms - 1);
    const floor = artifactMinimumReadableVersion(
      ownerPermix,
      hydratedBefore,
      defaultClockBridgeData(beforeAt),
    );
    if (floor === null) continue;
    if (fileContext && fileContext.allVersions.length > 0) {
      const latestAtCutoff = latestCompatibleVersion(
        fileContext.allVersions,
        fileContext.contentTypePrefix,
        cutoffAt,
      );
      if (latestAtCutoff === undefined || latestAtCutoff < floor) continue;
    }
    return { cutoffAt, beforeAt, beforeFloor: floor };
  }
  return null;
};

export const planBindingReconciliation = async (
  snapshot: CapturedBindingSnapshot,
  options: PlanReconcileOptions = {},
): Promise<PlannedBindingReconcile[]> => {
  const activeBindings = snapshot.bindings.filter((binding) => !isBindingOwnerTombstoning(binding));
  if (activeBindings.length === 0) return [];

  let afterSourceById: Map<string, Artifact>;
  let hydratedAfter: Map<string, HydratedRecord>;

  if (options.reuseBeforeAsAfter) {
    afterSourceById = snapshot.sourcesBefore;
    hydratedAfter = snapshot.hydratedBefore;
  } else {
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
    afterSourceById = new Map(afterSources.map((artifact) => [artifact.id, artifact]));
    const rawHydratedAfter = await hydrateArtifactsForReconcile(afterSources);
    // why: resourceBindingReconcile:permission runs before softDeleteCascade / syncPermissionDescendants
    // remove ArtifactEffectivePermission join rows, so strip entries whose ArtifactPermission is already tombstoned.
    hydratedAfter = new Map<string, HydratedRecord>();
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
  }

  const fileIds = [...snapshot.sourcesBefore.values()]
    .filter((source) => source.kind === ArtifactKind.file)
    .map((source) => source.id);

  const hasBeforeOverrides = Boolean(
    options.overrideBeforeMemberships ||
      options.overrideBeforeOrgUsers ||
      options.overrideBeforeSpaceUsers,
  );

  const [versionsByFile, beforePermixes, afterPermixes, policies] = await Promise.all([
    fetchActiveFileVersions(fileIds),
    fetchOwnerPermixMap(activeBindings, {
      overrideUserMemberships: options.overrideBeforeMemberships,
      overrideOrgUsers: options.overrideBeforeOrgUsers,
      overrideSpaceUsers: options.overrideBeforeSpaceUsers,
    }),
    hasBeforeOverrides ? fetchOwnerPermixMap(activeBindings) : Promise.resolve(null),
    resolvePreserveOnRevokeMap(activeBindings),
  ]);

  const resolvedAfterPermixes = afterPermixes ?? beforePermixes;
  const now = options.afterAt ?? new Date();
  const beforeBridge = options.beforeAt ? defaultClockBridgeData(options.beforeAt) : undefined;
  const afterBridge = options.afterAt ? defaultClockBridgeData(options.afterAt) : undefined;

  const plan: PlannedBindingReconcile[] = [];
  for (const binding of activeBindings) {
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
    const afterFloor = afterHydrated
      ? artifactMinimumReadableVersion(afterPermix, afterHydrated, afterBridge)
      : null;

    const bindingTypeSpec = resourceBindingType(binding.targetModel, binding.bindingType);
    const contentTypePrefix = bindingTypeSpec?.artifact.contentTypePrefix;
    const allVersions = versionsByFile.get(sourceId) ?? [];
    const latestNow = latestCompatibleVersion(allVersions, contentTypePrefix);

    const stillReadable =
      afterFloor !== null &&
      (source.kind !== ArtifactKind.file ||
        allVersions.length === 0 ||
        (latestNow !== undefined && latestNow >= afterFloor));

    if (stillReadable) {
      plan.push({ binding, source, ownerPermix: beforePermix, outcome: { action: 'keep' } });
      continue;
    }

    let beforeFloor: number | null =
      !options.reuseBeforeAsAfter && beforeHydrated
        ? artifactMinimumReadableVersion(beforePermix, beforeHydrated, beforeBridge)
        : null;
    let effectiveCutoffAt = options.cutoffAt;
    let effectiveBeforeAt = options.beforeAt;

    // If the binding wasn't readable at wall-clock `before` (or we're reconciling time-based expiry),
    // resolve this specific binding owner's latest expired grant cutoff <= now.
    if (beforeFloor === null && beforeHydrated && !options.beforeAt) {
      const expired = findLatestExpiredCutoff(
        beforePermix,
        beforeHydrated,
        now,
        source.kind === ArtifactKind.file ? { allVersions, contentTypePrefix } : undefined,
      );
      if (expired) {
        beforeFloor = expired.beforeFloor;
        effectiveCutoffAt = expired.cutoffAt;
        effectiveBeforeAt = expired.beforeAt;
      }
    }

    const policy = policies.get(binding.id) ?? 'preserve';
    if (policy === 'none' || beforeFloor === null) {
      plan.push({ binding, source, ownerPermix: beforePermix, outcome: { action: 'drop' } });
      continue;
    }

    if (source.kind === ArtifactKind.file) {
      const latestEligible = latestCompatibleVersion(
        allVersions,
        contentTypePrefix,
        effectiveCutoffAt,
      );
      if (latestEligible === undefined || latestEligible < beforeFloor) {
        plan.push({ binding, source, ownerPermix: beforePermix, outcome: { action: 'drop' } });
        continue;
      }
    }

    plan.push({
      binding,
      source,
      ownerPermix: beforePermix,
      outcome: {
        action: 'preserve',
        fromVersion: beforeFloor,
        cutoffAt: effectiveCutoffAt,
        beforeAt: effectiveBeforeAt,
      },
    });
  }

  return plan;
};
