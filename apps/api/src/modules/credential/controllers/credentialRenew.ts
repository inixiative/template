/**
 * @atlas
 * @kind controller
 * @partOf feature:credentials
 */
import { contextResource } from '#/lib/context/contextResource';
import { renewCredential } from '#/lib/credentials/renewCredential';
import { makeController } from '#/lib/utils/makeController';
import { credentialRenewRoute } from '#/modules/credential/routes/credentialRenew';

export const credentialRenewController = makeController(
  credentialRenewRoute,
  async (c, respond) => {
    c.header('Cache-Control', 'no-store');
    return respond.ok(await renewCredential(contextResource<'credential'>(c)));
  },
);
