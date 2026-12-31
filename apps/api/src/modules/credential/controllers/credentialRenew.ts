/**
 * @atlas
 * @kind controller
 * @partOf feature:credentials
 */
import { ApiError } from '@inixiative/api-client';
import { db } from '@template/db';
import { contextResource } from '#/lib/context/contextResource';
import { redactCredential } from '#/lib/credentials/redactCredential';
import { renewCredential } from '#/lib/credentials/renewCredential';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { credentialRenewRoute } from '#/modules/credential/routes/credentialRenew';

export const credentialRenewController = makeController(
  credentialRenewRoute,
  async (c, respond) => {
    const credential = contextResource<'credential'>(c);
    c.header('Cache-Control', 'no-store');
    if (c.req.header('x-batch-id') || db.isInTxn()) {
      throw makeError({
        status: 400,
        message: 'Renew authentication directly; renewal cannot run in a batch transaction',
      });
    }
    try {
      await renewCredential(credential.id, {
        manual: true,
        force: true,
        permix: c.get('permix'),
      });
    } catch (error) {
      if (error instanceof ApiError) {
        throw makeError({ status: error.status as 400 | 403 | 409 | 503, message: error.code });
      }
      throw error;
    }
    return respond.ok(
      redactCredential(await db.credential.findUniqueOrThrow({ where: { id: credential.id } })),
    );
  },
);
