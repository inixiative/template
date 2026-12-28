/**
 * @atlas
 * @kind utils
 * @partOf feature:files
 * @uses none
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { OwnedArtifact } from '#/modules/artifact/services/artifactOwner';

type TombstoningOwners = {
  userIds: Set<string>;
  organizationIds: Set<string>;
  spaceIds: Set<string>;
  orgUserKeys: Set<string>;
  spaceUserKeys: Set<string>;
};

const tombstoningOwnersStorage = new AsyncLocalStorage<TombstoningOwners>();
const suppressedHookArtifactsStorage = new AsyncLocalStorage<Set<string>>();

const OWNER_MODELS = new Set(['User', 'Organization', 'Space', 'OrganizationUser', 'SpaceUser']);

const stringField = (row: Record<string, unknown>, field: string): string | null =>
  typeof row[field] === 'string' ? (row[field] as string) : null;

/**
 * Marks the owners being tombstoned during a `softDeleteCascade` pass so `planBindingReconciliation`
 * skips bindings whose own owner (or enclosing Organization/Space) is being soft-deleted alongside them.
 * Merges with any enclosing cascade scope (e.g., Organization → Space → SpaceUser).
 */
export const withTombstoningOwners = <T>(
  model: string,
  rows: Record<string, unknown>[],
  fn: () => Promise<T>,
): Promise<T> => {
  if (!OWNER_MODELS.has(model) || rows.length === 0) return fn();

  const outer = tombstoningOwnersStorage.getStore();
  const next: TombstoningOwners = {
    userIds: new Set(outer?.userIds),
    organizationIds: new Set(outer?.organizationIds),
    spaceIds: new Set(outer?.spaceIds),
    orgUserKeys: new Set(outer?.orgUserKeys),
    spaceUserKeys: new Set(outer?.spaceUserKeys),
  };

  for (const row of rows) {
    if (model === 'User') {
      const id = stringField(row, 'id');
      if (id) next.userIds.add(id);
    } else if (model === 'Organization') {
      const id = stringField(row, 'id');
      if (id) next.organizationIds.add(id);
    } else if (model === 'Space') {
      const id = stringField(row, 'id');
      if (id) next.spaceIds.add(id);
    } else if (model === 'OrganizationUser') {
      const orgId = stringField(row, 'organizationId');
      const userId = stringField(row, 'userId');
      if (orgId && userId) next.orgUserKeys.add(`${orgId}:${userId}`);
    } else if (model === 'SpaceUser') {
      const orgId = stringField(row, 'organizationId');
      const spaceId = stringField(row, 'spaceId');
      const userId = stringField(row, 'userId');
      if (orgId && spaceId && userId) next.spaceUserKeys.add(`${orgId}:${spaceId}:${userId}`);
    }
  }

  return tombstoningOwnersStorage.run(next, fn);
};

export const isBindingOwnerTombstoning = (binding: OwnedArtifact): boolean => {
  const store = tombstoningOwnersStorage.getStore();
  if (!store) return false;
  if (binding.userId && store.userIds.has(binding.userId)) return true;
  if (binding.organizationId && store.organizationIds.has(binding.organizationId)) return true;
  if (binding.spaceId && store.spaceIds.has(binding.spaceId)) return true;
  if (
    binding.ownerModel === 'OrganizationUser' &&
    binding.organizationId &&
    binding.userId &&
    store.orgUserKeys.has(`${binding.organizationId}:${binding.userId}`)
  ) {
    return true;
  }
  if (
    binding.ownerModel === 'SpaceUser' &&
    binding.organizationId &&
    binding.spaceId &&
    binding.userId &&
    store.spaceUserKeys.has(`${binding.organizationId}:${binding.spaceId}:${binding.userId}`)
  ) {
    return true;
  }
  return false;
};

/**
 * Suppresses hook-driven binding reconciliation for `artifactIds` during multi-step mutations
 * (e.g., `transferArtifact`) that capture their own pre-mutation snapshot and call
 * `reconcileCapturedBindings` once at the end.
 */
export const withoutHookBindingReconcile = <T>(
  artifactIds: string[],
  fn: () => Promise<T>,
): Promise<T> => {
  if (artifactIds.length === 0) return fn();
  const outer = suppressedHookArtifactsStorage.getStore();
  const next = new Set(outer);
  for (const id of artifactIds) next.add(id);
  return suppressedHookArtifactsStorage.run(next, fn);
};

export const isHookReconcileSuppressed = (artifactId: string): boolean =>
  suppressedHookArtifactsStorage.getStore()?.has(artifactId) ?? false;

export const filterUnsuppressedArtifactIds = (artifactIds: string[]): string[] => {
  const store = suppressedHookArtifactsStorage.getStore();
  if (!store || store.size === 0) return artifactIds;
  return artifactIds.filter((id) => !store.has(id));
};
