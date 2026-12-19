/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:errors
 */
import { emptySideKeyColumns, polymorphicAxis, polymorphicKeyColumns } from '@template/db';
import {
  ResourceBindingOwnerModel,
  ResourceBindingTargetModel,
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

export type ResourceBindingTargetInput = {
  targetModel?: ResourceBindingTargetModel | null;
  targetUserId?: string | null;
  targetOrganizationId?: string | null;
  targetSpaceId?: string | null;
  targetCustomerRelationshipId?: string | null;
  bindingType?: string | null;
};

const emptyTargetKeys = emptySideKeyColumns(
  polymorphicAxis('ResourceBinding', 'targetModel'),
) as Omit<ResourceBindingTargetColumns, 'targetModel'>;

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

  switch (owner.ownerModel) {
    case ResourceBindingOwnerModel.User:
      return (
        target.targetModel === ResourceBindingTargetModel.User &&
        target.targetUserId === owner.userId
      );
    case ResourceBindingOwnerModel.Organization:
      return target.targetOrganizationId === owner.organizationId;
    case ResourceBindingOwnerModel.Space:
      return (
        target.targetOrganizationId === owner.organizationId &&
        target.targetSpaceId === owner.spaceId
      );
    case ResourceBindingOwnerModel.OrganizationUser:
      return (
        target.targetModel === ResourceBindingTargetModel.OrganizationUser &&
        target.targetOrganizationId === owner.organizationId &&
        target.targetUserId === owner.userId
      );
    case ResourceBindingOwnerModel.SpaceUser:
      return (
        target.targetModel === ResourceBindingTargetModel.SpaceUser &&
        target.targetOrganizationId === owner.organizationId &&
        target.targetSpaceId === owner.spaceId &&
        target.targetUserId === owner.userId
      );
  }
};

export const validateResourceBindingTarget = (
  owner: OwnerRef,
  input: ResourceBindingTargetInput,
): ResourceBindingTargetColumns => {
  const hasAnyTargetId =
    input.targetUserId != null ||
    input.targetOrganizationId != null ||
    input.targetSpaceId != null ||
    input.targetCustomerRelationshipId != null;

  if (input.targetModel === undefined) {
    if (hasAnyTargetId) {
      throw makeError({
        status: 422,
        message: 'targetModel is required when target IDs are provided',
      });
    }
    if (input.bindingType != null) {
      return targetColumnsFromOwner(owner);
    }
    return EMPTY_TARGET;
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

  const target: ResourceBindingTargetColumns = {
    targetModel: input.targetModel,
    targetUserId: input.targetUserId ?? null,
    targetOrganizationId: input.targetOrganizationId ?? null,
    targetSpaceId: input.targetSpaceId ?? null,
    targetCustomerRelationshipId: input.targetCustomerRelationshipId ?? null,
  };

  // Fill carried organization/space chain from owner when omitted on a child target.
  if (
    owner.organizationId &&
    target.targetOrganizationId === null &&
    polymorphicKeyColumns('ResourceBinding', 'targetModel', input.targetModel).includes(
      'targetOrganizationId',
    )
  ) {
    target.targetOrganizationId = owner.organizationId;
  }
  if (
    owner.spaceId &&
    target.targetSpaceId === null &&
    polymorphicKeyColumns('ResourceBinding', 'targetModel', input.targetModel).includes(
      'targetSpaceId',
    )
  ) {
    target.targetSpaceId = owner.spaceId;
  }

  const requiredColumns = polymorphicKeyColumns(
    'ResourceBinding',
    'targetModel',
    input.targetModel,
  );
  for (const column of requiredColumns) {
    if (!target[column as keyof ResourceBindingTargetColumns]) {
      throw makeError({
        status: 422,
        message: `${column} is required when targetModel is ${input.targetModel}`,
      });
    }
  }

  for (const column of Object.keys(emptyTargetKeys)) {
    if (
      !requiredColumns.includes(column) &&
      target[column as keyof ResourceBindingTargetColumns] != null
    ) {
      throw makeError({
        status: 422,
        message: `${column} is not allowed when targetModel is ${input.targetModel}`,
      });
    }
  }

  if (!isResourceBindingTargetWithinOwner(owner, target)) {
    throw makeError({
      status: 422,
      message: `Target ${input.targetModel} does not belong to this ${owner.ownerModel}`,
    });
  }

  return target;
};
