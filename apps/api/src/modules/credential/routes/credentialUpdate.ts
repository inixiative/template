/**
 * @atlas
 * @kind route
 * @partOf feature:credentials
 */
import { updateRoute } from '#/lib/routeTemplates';
import {
  credentialResponseSchema,
  credentialUpdateBodyRefinement,
  credentialUpdateBodySchema,
} from '#/modules/credential/schemas/credentialSchemas';
import { Modules } from '#/modules/modules';

export const credentialUpdateRoute = updateRoute({
  model: Modules.credential,
  permission: 'manage',
  bodySchema: credentialUpdateBodySchema,
  bodyRefinement: credentialUpdateBodyRefinement,
  responseSchema: credentialResponseSchema,
  description: "Updates a credential's name, secret, granted scopes, or expiry.",
});
