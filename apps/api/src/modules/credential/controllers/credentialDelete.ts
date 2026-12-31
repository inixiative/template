/**
 * @atlas
 * @kind controller
 * @partOf feature:credentials
 */
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { makeController } from '#/lib/utils/makeController';
import { credentialDeleteRoute } from '#/modules/credential/routes/credentialDelete';

export const credentialDeleteController = makeController(
  credentialDeleteRoute,
  async (c, respond) => {
    const { id } = contextResource<'credential'>(c);
    await db.credential.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'revoked' },
    });
    return respond.noContent();
  },
);
