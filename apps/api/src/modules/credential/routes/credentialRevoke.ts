/**
 * @atlas
 * @kind route
 * @partOf feature:credentials
 */
import { actionRoute } from '#/lib/routeTemplates';
import { credentialResponseSchema } from '#/modules/credential/schemas/credentialSchemas';
import { Modules } from '#/modules/modules';

export const credentialRevokeRoute = actionRoute({
  model: Modules.credential,
  action: 'revoke',
  permission: 'manage',
  responseSchema: credentialResponseSchema,
  description: 'Soft-deletes (revokes) a credential and drops its refresh-token claims.',
});
