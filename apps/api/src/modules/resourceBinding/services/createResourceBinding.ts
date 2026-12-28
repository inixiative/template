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
import type { Context } from 'hono';
import { contextArtifactOwner, ownerColumns } from '#/modules/artifact/services/artifactOwner';
import type {
  ResourceBindingCreateBody,
  ResourceBindingUpdateBody,
} from '#/modules/resourceBinding/schemas/resourceBindingSchemas';
import { validateResourceBindingArtifact } from '#/modules/resourceBinding/validations/validateResourceBindingArtifact';
import type { AppEnv } from '#/types/appEnv';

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
  readAccess: body.readAccess,
});

export const createResourceBinding = async (
  c: Context<AppEnv>,
  body: ResourceBindingCreateBody,
): Promise<ResourceBinding> => {
  const bindingType = body.bindingType ?? null;
  const columns = ownerColumns(contextArtifactOwner(c));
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
    await validateResourceBindingArtifact(c.get('permix'), body.sourceArtifactId, type);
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
      readAccess: body.readAccess ?? type?.defaultReadAccess ?? 'private',
    },
  });
};
