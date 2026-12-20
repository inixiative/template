/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, toPrismaJsonValue } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { resourceBindingTypeDefinition } from '@template/shared/resourceBinding';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';
import { type OwnerRef, ownerColumns } from '#/modules/artifact/services/artifactOwner';
import type { ResourceBindingCreateBody } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';
import {
  resolveResourceBindingTarget,
  resourceBindingTargetWhere,
} from '#/modules/resourceBinding/validations/resolveResourceBindingTarget';
import { validateResourceBindingArtifact } from '#/modules/resourceBinding/validations/validateResourceBindingArtifact';

export const createResourceBinding = async (
  permix: Permix,
  owner: OwnerRef,
  body: ResourceBindingCreateBody,
): Promise<ResourceBinding> => {
  const target = resolveResourceBindingTarget(owner, body);
  const bindingType = body.bindingType ?? null;
  const definition = bindingType ? resourceBindingTypeDefinition(bindingType) : null;

  const sourceData =
    body.sourceModel === ResourceBindingSourceModel.url
      ? {
          sourceModel: ResourceBindingSourceModel.url,
          sourceArtifactId: null,
          url: body.url ?? null,
        }
      : {
          sourceModel: ResourceBindingSourceModel.Artifact,
          sourceArtifactId: body.sourceArtifactId ?? null,
          url: null,
        };

  return db.txn(async () => {
    const existing =
      definition?.cardinality === 'single' && bindingType
        ? await db.findForUpdate<ResourceBinding>(
            'ResourceBinding',
            { ...resourceBindingTargetWhere(target), bindingType },
            { upserting: true },
          )
        : [];

    if (
      sourceData.sourceModel === ResourceBindingSourceModel.Artifact &&
      sourceData.sourceArtifactId
    ) {
      await validateResourceBindingArtifact(permix, owner, sourceData.sourceArtifactId);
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
        ...ownerColumns(owner),
        ...target,
        bindingType,
        ...sourceData,
        ...(body.order !== undefined ? { order: body.order } : {}),
        ...(body.mediaSettings !== undefined
          ? { mediaSettings: toPrismaJsonValue(body.mediaSettings) }
          : {}),
        ...(body.conditions !== undefined
          ? { conditions: toPrismaJsonValue(body.conditions) }
          : {}),
        ...(body.preserveOnRevoke !== undefined ? { preserveOnRevoke: body.preserveOnRevoke } : {}),
      },
    });
  });
};
