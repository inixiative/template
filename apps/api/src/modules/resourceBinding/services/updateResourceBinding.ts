/**
 * @atlas
 * @kind service
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { db, type Prisma } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { makeError } from '#/lib/errors';
import type { ResourceBindingUpdateBody } from '#/modules/resourceBinding/schemas/resourceBindingSchemas';
import { resourceBindingJsonValue } from '#/modules/resourceBinding/services/resourceBindingMutationData';

export const updateResourceBinding = async (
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

    const updateData: Prisma.ResourceBindingUncheckedUpdateInput = {
      ...(body.order !== undefined ? { order: body.order } : {}),
      ...(body.mediaSettings !== undefined
        ? { mediaSettings: resourceBindingJsonValue(body.mediaSettings) }
        : {}),
      ...(body.conditions !== undefined
        ? { conditions: resourceBindingJsonValue(body.conditions) }
        : {}),
      ...(body.preserveOnRevoke !== undefined ? { preserveOnRevoke: body.preserveOnRevoke } : {}),
    };

    return db.resourceBinding.update({
      where: { id: current.id },
      data: updateData,
    });
  });
