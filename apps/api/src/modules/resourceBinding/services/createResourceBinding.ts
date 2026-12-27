/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { db, toPrismaJsonValue } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { resourceBindingType } from '@template/shared/resourceBinding';
import { isUndefined, omitBy, pick } from 'es-toolkit';
import { type OwnerRef, ownerColumns } from '#/modules/artifact/services/artifactOwner';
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
  const explicitTarget = omitBy(pick(body, TARGET_COLUMNS), isUndefined);
  const target =
    bindingType && Object.keys(explicitTarget).length === 0 ? ownerAsTarget : explicitTarget;
  const type = resourceBindingType(target.targetModel, bindingType);

  if (body.sourceModel === 'Artifact' && body.sourceArtifactId) {
    await validateResourceBindingArtifact(body.sourceArtifactId, type);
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
};
