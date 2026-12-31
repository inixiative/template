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

export const integrationReadManyCredentialsRoute = readRoute({
  model: Modules.integration,
  submodel: Modules.credential,
  many: true,
  paginate: true,
  filterLens: {
    parent: lensFor('Credential'),
    root: {
      picks: ['id', 'createdAt', 'name', 'method', 'authenticationStatus', 'expiresAt'],
    },
  },
  responseSchema: credentialResponseSchema,
  submodelPermission: 'manage',
  description: "Lists an integration's credentials: method, status, and expiry, never a secret.",
});
