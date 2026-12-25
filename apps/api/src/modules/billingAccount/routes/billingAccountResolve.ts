/**
 * @atlas
 * @kind route
 * @partOf feature:billing
 * @uses primitive:routeTemplates
 */
import { readRoute } from '#/lib/routeTemplates';
import {
  billingAccountResolveQuerySchema,
  billingAccountResolveResponseSchema,
} from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';

export const billingAccountResolveRoute = readRoute({
  model: Modules.billingAccount,
  action: 'resolve',
  selfAuthorized: 'billingAccountResolve',
  skipId: true,
  query: billingAccountResolveQuerySchema,
  responseSchema: billingAccountResolveResponseSchema,
  description: 'Resolves the billing account that pays for a record.',
});
