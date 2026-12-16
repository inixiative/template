/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { db, type Prisma, rowPolymorphicAxisPointsAt } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import type { ResourceBindingResource } from '@template/shared/resourceBinding';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { makeError } from '#/lib/errors';
import type { ResourceBindingUpdateBody } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';
import {
  resourceBindingJsonValue,
  resourceBindingSourceData,
} from '#/modules/resourceBinding/services/resourceBindingMutationData';
import { validateResourceBindingArtifact } from '#/modules/resourceBinding/validations/validateResourceBindingArtifact';
import { validateResourceBindingTypeAndSource } from '#/modules/resourceBinding/validations/validateResourceBindingTypeAndSource';
import { validateResourceBindingUserMutable } from '#/modules/resourceBinding/validations/validateResourceBindingUserMutable';

export const updateResourceBinding = async (
  permix: Permix,
  bindingId: string,
  body: ResourceBindingUpdateBody,
): Promise<ResourceBinding> =>
  db.txn(async () => {
    const [current] = await db.findForUpdate<ResourceBinding>('ResourceBinding', {
      id: bindingId,
    });
    if (!current) {
      throw makeError({ status: 404, message: 'ResourceBinding not found' });
    }

    const resourceRow = rowPolymorphicAxisPointsAt(
      current as Record<string, unknown>,
      'ResourceBinding',
      'resourceModel',
    );
    if (!resourceRow) {
      throw makeError({ status: 422, message: 'ResourceBinding has no valid resource' });
    }
    const resource: ModelRow<ResourceBindingResource> = {
      model: resourceRow.model as ResourceBindingResource,
      id: resourceRow.id,
    };

    const sourceTouched =
      body.sourceModel !== undefined ||
      body.sourceArtifactId !== undefined ||
      body.url !== undefined;

    const nextSourceModel = body.sourceModel ?? current.sourceModel;
    const switchingSourceModel =
      body.sourceModel !== undefined && body.sourceModel !== current.sourceModel;
    const defaultSourceArtifactId = switchingSourceModel ? null : current.sourceArtifactId;
    const defaultUrl = switchingSourceModel ? null : current.url;
    const nextSourceArtifactId =
      body.sourceArtifactId !== undefined ? body.sourceArtifactId : defaultSourceArtifactId;
    const nextUrl = body.url !== undefined ? body.url : defaultUrl;

    const definition = validateResourceBindingTypeAndSource(resource.model, current.bindingType, {
      sourceModel: nextSourceModel,
      sourceArtifactId: nextSourceArtifactId,
      url: nextUrl,
    });
    validateResourceBindingUserMutable(current.bindingType, definition);

    if (sourceTouched && nextSourceModel === ResourceBindingSourceModel.Artifact) {
      await validateResourceBindingArtifact(
        permix,
        resource,
        current.bindingType,
        definition,
        nextSourceArtifactId!,
      );
    }

    const updateData: Prisma.ResourceBindingUncheckedUpdateInput = {
      ...(sourceTouched
        ? resourceBindingSourceData({
            sourceModel: nextSourceModel,
            sourceArtifactId: nextSourceArtifactId,
            url: nextUrl,
          })
        : {}),
      ...(body.order !== undefined ? { order: body.order } : {}),
      ...(body.media !== undefined ? { media: resourceBindingJsonValue(body.media) } : {}),
      ...(body.conditions !== undefined
        ? { conditions: resourceBindingJsonValue(body.conditions) }
        : {}),
    };

    return db.resourceBinding.update({
      where: { id: current.id },
      data: updateData,
    });
  });
