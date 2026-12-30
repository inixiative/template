/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:email
 * @uses primitive:routeTemplates
 */
import { readRoute, sourceValuesResponseSchema } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const meReadSourceValuesCommunicationLogRoute = readRoute({
  model: Modules.me,
  submodel: Modules.communicationLog,
  submodelPermission: 'read',
  action: 'readSourceValues',
  skipId: true,
  responseSchema: sourceValuesResponseSchema,
  description: 'Filter source values for personal communication logs.',
});
