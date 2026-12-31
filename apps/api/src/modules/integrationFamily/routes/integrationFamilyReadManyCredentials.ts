/**
 * @atlas
 * @kind route
 * @partOf feature:integrations, feature:credentials
 * @uses primitive:routeTemplates
 */
import { lensFor } from '@template/db/lens';
import { readRoute } from '#/lib/routeTemplates';
import { credentialResponseSchema } from '#/modules/credential/schemas/credentialSchemas';
import { Modules } from '#/modules/modules';

export const integrationFamilyReadManyCredentialsRoute = readRoute({
  model: Modules.integrationFamily,
  submodel: Modules.credential,
  many: true,
  paginate: true,
  filterLens: { parent: lensFor('Credential') },
  responseSchema: credentialResponseSchema,
  submodelPermission: 'manage',
});
