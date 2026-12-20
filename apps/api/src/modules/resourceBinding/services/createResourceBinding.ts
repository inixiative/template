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
import type { BindingOwner } from '#/lib/permissions/ownerPermissions';
import { validateRecordPermission } from '#/lib/permissions/validateRecordPermission';
import { ownerColumns } from '#/modules/artifact/services/artifactOwner';
import type { ResourceBindingCreateBody } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';
import {
  resolveResourceBindingTarget,
  resourceBindingTargetWhere,
} from '#/modules/resourceBinding/validations/resolveResourceBindingTarget';
import { validateResourceBindingArtifact } from '#/modules/resourceBinding/validations/validateResourceBindingArtifact';

export const createResourceBinding = async (
  permix: Permix,
  owner: BindingOwner,
  body: ResourceBindingCreateBody,
): Promise<ResourceBinding> => {
  const target = resolveResourceBindingTarget(owner, body);
  const bindingType = body.bindingType ?? null;
  const definition = bindingType ? resourceBindingTypeDefinition(bindingType) : null;

  return db.txn(async () => {
    const existing =
      definition?.cardinality === 'single' && bindingType && target.targetModel
        ? await db.findForUpdate<ResourceBinding>(
            'ResourceBinding',
            { ...resourceBindingTargetWhere(target), bindingType },
            { upserting: true },
          )
        : [];

    if (body.sourceModel === ResourceBindingSourceModel.Artifact && body.sourceArtifactId) {
      await validateResourceBindingArtifact(permix, owner, body.sourceArtifactId);
    }

    for (const row of existing) {
      await validateRecordPermission(permix, 'resourceBinding', row, 'delete');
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
        sourceModel: body.sourceModel,
        sourceArtifactId: body.sourceArtifactId ?? null,
        url: body.url ?? null,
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
