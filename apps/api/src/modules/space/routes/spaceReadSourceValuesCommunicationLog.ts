/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:email
 * @uses primitive:routeTemplates
 */
import { readRoute, sourceValuesResponseSchema } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const spaceReadSourceValuesCommunicationLogRoute = readRoute({
  model: Modules.space,
  submodel: Modules.communicationLog,
  submodelPermission: 'read',
  action: 'readSourceValues',
  responseSchema: sourceValuesResponseSchema,
  description: 'Filter source values for space communication logs.',
});
