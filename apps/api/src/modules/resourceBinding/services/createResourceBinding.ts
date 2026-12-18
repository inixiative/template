/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { childWhereForParentAlongEdge, db, type Prisma, parentEdgeOf } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import type { ResourceBindingResource } from '@template/shared/resourceBinding';
import type { ModelRow } from '@template/shared/utils/modelRow';
import type { ResourceBindingCreateBody } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';
import {
  resourceBindingJsonValue,
  resourceBindingSourceData,
} from '#/modules/resourceBinding/services/resourceBindingMutationData';
import { validateResourceBindingArtifact } from '#/modules/resourceBinding/validations/validateResourceBindingArtifact';
import { validateResourceBindingTypeAndSource } from '#/modules/resourceBinding/validations/validateResourceBindingTypeAndSource';
import { validateResourceBindingUserMutable } from '#/modules/resourceBinding/validations/validateResourceBindingUserMutable';

export const createResourceBinding = async (
  permix: Permix,
  resource: ModelRow<ResourceBindingResource>,
  body: ResourceBindingCreateBody,
): Promise<ResourceBinding> => {
  const definition = validateResourceBindingTypeAndSource(resource.model, body.bindingType, body);
  validateResourceBindingUserMutable(body.bindingType, definition);

  const sourceData = resourceBindingSourceData(body);
  const resourceColumns = childWhereForParentAlongEdge(
    'ResourceBinding',
    parentEdgeOf('ResourceBinding')!,
    resource,
  )!;

  return db.txn(async () => {
    const existing =
      definition.cardinality === 'single'
        ? await db.findForUpdate<ResourceBinding>(
            'ResourceBinding',
            { ...resourceColumns, bindingType: body.bindingType },
            { upserting: true },
          )
        : [];

    if (sourceData.sourceModel === ResourceBindingSourceModel.Artifact) {
      await validateResourceBindingArtifact(
        permix,
        resource,
        body.bindingType,
        definition,
        sourceData.sourceArtifactId,
      );
    }

    if (existing.length > 0) {
      return db.resourceBinding.update({
        where: { id: existing[0]!.id },
        data: {
          ...sourceData,
          ...(body.media !== undefined ? { media: resourceBindingJsonValue(body.media) } : {}),
          ...(body.conditions !== undefined
            ? { conditions: resourceBindingJsonValue(body.conditions) }
            : {}),
        },
      });
    }

    return db.resourceBinding.create({
      data: {
        ...resourceColumns,
        bindingType: body.bindingType,
        ...sourceData,
        ...(body.order !== undefined ? { order: body.order } : {}),
        ...(body.media !== undefined ? { media: resourceBindingJsonValue(body.media) } : {}),
        ...(body.conditions !== undefined
          ? { conditions: resourceBindingJsonValue(body.conditions) }
          : {}),
      } as Prisma.ResourceBindingUncheckedCreateInput,
    });
  });
};
