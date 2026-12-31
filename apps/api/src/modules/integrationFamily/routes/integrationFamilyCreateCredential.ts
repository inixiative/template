/**
 * @atlas
 * @kind route
 * @partOf feature:integrations, feature:credentials
 * @uses primitive:routeTemplates
 */
import { createRoute } from '#/lib/routeTemplates';
import {
  credentialCreateBodySchema,
  credentialResponseSchema,
} from '#/modules/credential/schemas/credentialSchemas';
import { Modules } from '#/modules/modules';

export const integrationFamilyCreateCredentialRoute = createRoute({
  model: Modules.integrationFamily,
  submodel: Modules.credential,
  submodelPermission: 'create',
  bodySchema: credentialCreateBodySchema,
  responseSchema: credentialResponseSchema,
  description: 'Creates an encrypted credential attached to this integration family.',
});
