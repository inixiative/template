/**
 * @atlas
 * @kind route
 * @partOf feature:credentials
 */
import { actionRoute } from '#/lib/routeTemplates';
import { credentialResponseSchema } from '#/modules/credential/schemas/credentialSchemas';
import { Modules } from '#/modules/modules';

export const credentialRenewRoute = actionRoute({
  model: Modules.credential,
  action: 'renew',
  permission: 'manage',
  responseSchema: credentialResponseSchema,
  description: "Renews a credential's authentication with its provider now.",
});
