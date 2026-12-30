/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { readRoute, sourceValuesResponseSchema } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const adminCommunicationLogReadSourceValuesRoute = readRoute({
  model: Modules.communicationLog,
  action: 'readSourceValues',
  skipId: true,
  admin: true,
  responseSchema: sourceValuesResponseSchema,
  description: 'Filter source values for admin communication logs.',
});
