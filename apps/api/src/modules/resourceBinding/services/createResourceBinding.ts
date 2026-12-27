/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, toPrismaJsonValue } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import type { Permix } from '@template/permissions/client';
import { resourceBindingType } from '@template/shared/resourceBinding';
import { isNil, isUndefined, omitBy, pick } from 'es-toolkit';
import type { OwnerRef } from '#/lib/permissions/ownerPermissions';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { ownerColumns } from '#/modules/artifact/services/artifactOwner';
import type {
  ResourceBindingCreateBody,
  ResourceBindingUpdateBody,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';
import { validateResourceBindingArtifact } from '#/modules/resourceBinding/validations/validateResourceBindingArtifact';

const TARGET_COLUMNS = [
  'targetModel',
  'targetUserId',
  'targetOrganizationId',
  'targetSpaceId',
  'targetCustomerRelationshipId',
] as const;

export const resourceBindingAttributeData = (body: ResourceBindingUpdateBody) => ({
  order: body.order,
  mediaSettings: toPrismaJsonValue(body.mediaSettings),
  conditions: toPrismaJsonValue(body.conditions),
  preserveOnRevoke: body.preserveOnRevoke,
});

export const createResourceBinding = async (
  permix: Permix,
  owner: OwnerRef,
  body: ResourceBindingCreateBody,
): Promise<ResourceBinding> => {
  const bindingType = body.bindingType ?? null;
  const columns = ownerColumns(owner);
  const ownerAsTarget = {
    targetModel: columns.ownerModel,
    targetUserId: columns.userId,
    targetOrganizationId: columns.organizationId,
    targetSpaceId: columns.spaceId,
  };
  const target = {
    ...(bindingType && body.targetModel === undefined ? ownerAsTarget : {}),
    ...omitBy(pick(body, TARGET_COLUMNS), isUndefined),
  };
  const type = resourceBindingType(target.targetModel, bindingType);

  return db.txn(async () => {
    const replaced = type?.isUnique
      ? await db.findForUpdate<ResourceBinding>(
          'ResourceBinding',
          { ...omitBy(ownerAsTarget, isNil), bindingType },
          { upserting: true },
        )
      : [];

    if (body.sourceArtifactId) {
      await validateResourceBindingArtifact(permix, owner, body.sourceArtifactId, type);
    }

    for (const row of replaced) {
      await validateRecordPermission(permix, 'resourceBinding', row, 'delete');
      await db.resourceBinding.update({
        where: { id: row.id },
        data: { deletedAt: new Date() },
      });
    }

    return db.resourceBinding.create({
      data: {
        ...columns,
        ...target,
        bindingType,
        isUnique: type?.isUnique ?? false,
        sourceModel: body.sourceModel,
        sourceArtifactId: body.sourceArtifactId ?? null,
        url: body.url ?? null,
        ...resourceBindingAttributeData(body),
      },
    });
  });
};
