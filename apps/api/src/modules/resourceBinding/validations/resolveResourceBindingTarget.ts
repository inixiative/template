/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:errors
 */
import { emptyPartyKeyColumns, polymorphicAxis, polymorphicKeyColumns } from '@template/db';
import type { ResourceBindingTargetModel } from '@template/db/generated/client/enums';
import { mapValues } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import type { OwnerRef } from '#/lib/permissions/ownerPermissions';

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

const emptyTargetKeys = emptyPartyKeyColumns(
  polymorphicAxis('ResourceBinding', 'targetModel'),
) as Omit<ResourceBindingTargetColumns, 'targetModel'>;

const TARGET_KEY_COLUMNS = Object.keys(emptyTargetKeys) as (keyof typeof emptyTargetKeys)[];

const EMPTY_TARGET: ResourceBindingTargetColumns = {
  targetModel: null,
  ...emptyTargetKeys,
};

const targetColumnsFromOwner = (owner: OwnerRef): ResourceBindingTargetColumns => ({
  ...EMPTY_TARGET,
  targetModel: owner.ownerModel as ResourceBindingTargetModel,
  targetUserId: owner.userId ?? null,
  targetOrganizationId: owner.organizationId ?? null,
  targetSpaceId: owner.spaceId ?? null,
});

export const resourceBindingTargetColumns = (
  row: Partial<ResourceBindingTargetColumns>,
): ResourceBindingTargetColumns => ({
  targetModel: row.targetModel ?? null,
  ...(mapValues(
    emptyTargetKeys,
    (_, column) => row[column as keyof typeof emptyTargetKeys] ?? null,
  ) as Omit<ResourceBindingTargetColumns, 'targetModel'>),
});

export const resourceBindingTargetWhere = (
  target: ResourceBindingTargetColumns,
): Record<string, string> => {
  if (!target.targetModel) {
    throw makeError({
      status: 422,
      message: 'targetModel is required to build a ResourceBinding target scope',
    });
  }
  const where: Record<string, string> = { targetModel: target.targetModel };
  for (const column of polymorphicKeyColumns(
    'ResourceBinding',
    'targetModel',
    target.targetModel,
  )) {
    const value = target[column as keyof ResourceBindingTargetColumns];
    if (typeof value !== 'string' || value.length === 0) {
      throw makeError({
        status: 422,
        message: `${column} is required when targetModel is ${target.targetModel}`,
      });
    }
    where[column] = value;
  }
  return where;
};

export const isResourceBindingTargetMatchingOwner = (
  owner: OwnerRef,
  target: ResourceBindingTargetColumns,
): boolean => {
  if (!target.targetModel) return true;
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
  if (input.targetModel === undefined) {
    const hasAnyTargetId = TARGET_KEY_COLUMNS.some((column) => input[column] != null);
    if (hasAnyTargetId) {
      throw makeError({
        status: 422,
        message: 'targetModel is required when target IDs are provided',
      });
    }
    return input.bindingType != null ? targetColumnsFromOwner(owner) : EMPTY_TARGET;
  }

  const target = resourceBindingTargetColumns(input);
  if (!isResourceBindingTargetMatchingOwner(owner, target)) {
    throw makeError({
      status: 422,
      message: `Target ${target.targetModel} must match this ${owner.ownerModel}`,
    });
  }
  return target;
};
