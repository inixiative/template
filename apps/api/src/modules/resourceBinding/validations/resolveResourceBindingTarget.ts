/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:errors
 */
import { emptySideKeyColumns, polymorphicAxis, polymorphicKeyColumns } from '@template/db';
import {
  ResourceBindingOwnerModel,
  type ResourceBindingTargetModel,
} from '@template/db/generated/client/enums';
import { makeError } from '#/lib/errors';
import type { OwnerRef } from '#/modules/artifact/services/artifactOwner';

export type ResourceBindingTargetColumns = {
  targetModel: ResourceBindingTargetModel | null;
  targetUserId: string | null;
  targetOrganizationId: string | null;
  targetSpaceId: string | null;
  targetCustomerRelationshipId: string | null;
};

export type ResourceBindingTargetInput = Partial<ResourceBindingTargetColumns> & {
  bindingType?: string | null;
};

const emptyTargetKeys = emptySideKeyColumns(
  polymorphicAxis('ResourceBinding', 'targetModel'),
) as Omit<ResourceBindingTargetColumns, 'targetModel'>;

const TARGET_KEY_COLUMNS = Object.keys(emptyTargetKeys) as (keyof typeof emptyTargetKeys)[];

const EMPTY_TARGET: ResourceBindingTargetColumns = {
  targetModel: null,
  ...emptyTargetKeys,
};

const OWNER_MODELS = new Set<string>(Object.values(ResourceBindingOwnerModel));

const targetColumnsFromOwner = (owner: OwnerRef): ResourceBindingTargetColumns => ({
  ...EMPTY_TARGET,
  targetModel: owner.ownerModel as ResourceBindingTargetModel,
  targetUserId: owner.userId ?? null,
  targetOrganizationId: owner.organizationId ?? null,
  targetSpaceId: owner.spaceId ?? null,
});

export const targetColumnsOfRow = (
  row: Partial<ResourceBindingTargetColumns>,
): ResourceBindingTargetColumns => {
  const columns = { ...EMPTY_TARGET, targetModel: row.targetModel ?? null };
  for (const column of TARGET_KEY_COLUMNS) columns[column] = row[column] ?? null;
  return columns;
};

export const resourceBindingTargetWhere = (
  target: ResourceBindingTargetColumns,
): Record<string, string> => {
  if (!target.targetModel) return {};
  const where: Record<string, string> = { targetModel: target.targetModel };
  for (const column of polymorphicKeyColumns(
    'ResourceBinding',
    'targetModel',
    target.targetModel,
  )) {
    const value = target[column as keyof ResourceBindingTargetColumns];
    if (typeof value === 'string') where[column] = value;
  }
  return where;
};

export const isResourceBindingTargetWithinOwner = (
  owner: OwnerRef,
  target: ResourceBindingTargetColumns,
): boolean => {
  if (!target.targetModel) return true;
  if (!OWNER_MODELS.has(target.targetModel)) return false;

  const expected = targetColumnsFromOwner(owner);
  return (
    target.targetModel === expected.targetModel &&
    TARGET_KEY_COLUMNS.every((column) => target[column] === expected[column])
  );
};

export const resolveResourceBindingTarget = (
  owner: OwnerRef,
  input: ResourceBindingTargetInput,
): ResourceBindingTargetColumns => {
  const hasAnyTargetId = TARGET_KEY_COLUMNS.some((column) => input[column] != null);

  if (input.targetModel === undefined) {
    if (hasAnyTargetId) {
      throw makeError({
        status: 422,
        message: 'targetModel is required when target IDs are provided',
      });
    }
    return input.bindingType != null ? targetColumnsFromOwner(owner) : EMPTY_TARGET;
  }

  if (input.targetModel === null) {
    if (hasAnyTargetId) {
      throw makeError({
        status: 422,
        message: 'target IDs must not be provided when targetModel is null',
      });
    }
    return EMPTY_TARGET;
  }

  const target = targetColumnsOfRow(input);
  const requiredColumns = polymorphicKeyColumns(
    'ResourceBinding',
    'targetModel',
    input.targetModel,
  );
  if (
    owner.organizationId &&
    target.targetOrganizationId === null &&
    requiredColumns.includes('targetOrganizationId')
  ) {
    target.targetOrganizationId = owner.organizationId;
  }
  if (owner.spaceId && target.targetSpaceId === null && requiredColumns.includes('targetSpaceId')) {
    target.targetSpaceId = owner.spaceId;
  }

  if (!isResourceBindingTargetWithinOwner(owner, target)) {
    throw makeError({
      status: 422,
      message: `Target ${input.targetModel} must match this ${owner.ownerModel}`,
    });
  }

  return target;
};
