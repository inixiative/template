/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, type Prisma } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import { type OwnerRef, ownerColumns } from '#/modules/artifact/services/artifactOwner';
import type { ResourceBindingCreateBody } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';
import {
  resourceBindingJsonValue,
  resourceBindingSourceData,
} from '#/modules/resourceBinding/services/resourceBindingMutationData';
import { validateResourceBindingArtifact } from '#/modules/resourceBinding/validations/validateResourceBindingArtifact';
import {
  resourceBindingTargetWhere,
  validateResourceBindingTarget,
} from '#/modules/resourceBinding/validations/validateResourceBindingTarget';
import { validateResourceBindingTypeAndSource } from '#/modules/resourceBinding/validations/validateResourceBindingTypeAndSource';

export const createResourceBinding = async (
  permix: Permix,
  owner: OwnerRef,
  body: ResourceBindingCreateBody,
): Promise<ResourceBinding> => {
  const target = validateResourceBindingTarget(owner, body);
  const bindingType = body.bindingType ?? null;
  const definition = validateResourceBindingTypeAndSource(target.targetModel, bindingType, body);

  const sourceData = resourceBindingSourceData(body);
  const ownerData = ownerColumns(owner);

  return db.txn(async () => {
    const existing =
      definition?.cardinality === 'single' && bindingType
        ? await db.findForUpdate<ResourceBinding>(
            'ResourceBinding',
            { ...resourceBindingTargetWhere(target), bindingType },
            { upserting: true },
          )
        : [];

    if (sourceData.sourceModel === ResourceBindingSourceModel.Artifact) {
      await validateResourceBindingArtifact(
        permix,
        owner,
        bindingType,
        definition,
        sourceData.sourceArtifactId,
      );
    }

    for (const row of existing) {
      if (!(await holdsOnRecord(permix, 'resourceBinding', row, 'delete'))) {
        throw makeError({ status: 403, message: 'Access denied' });
      }
      await db.resourceBinding.update({
        where: { id: row.id },
        data: { deletedAt: new Date() },
      });
    }

    return db.resourceBinding.create({
      data: {
        ...ownerData,
        ...target,
        bindingType,
        ...sourceData,
        ...(body.order !== undefined ? { order: body.order } : {}),
        ...(body.mediaSettings !== undefined
          ? { mediaSettings: resourceBindingJsonValue(body.mediaSettings) }
          : {}),
        ...(body.conditions !== undefined
          ? { conditions: resourceBindingJsonValue(body.conditions) }
          : {}),
        ...(body.preserveOnRevoke !== undefined ? { preserveOnRevoke: body.preserveOnRevoke } : {}),
      } as Prisma.ResourceBindingUncheckedCreateInput,
    });
  });
};
