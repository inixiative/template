/**
 * @atlas
 * @kind route
 * @partOf feature:users, feature:billing
 * @uses primitive:routeTemplates, feature:billing
 */
import { createRoute } from '#/lib/routeTemplates';
import {
  billingAccountCreateBodySchema,
  billingAccountReadResponseSchema,
} from '#/modules/billingAccount/schemas/billingAccountSchemas';
import { Modules } from '#/modules/modules';
import { OpenApiTags } from '#/modules/openApiTags';

export const meCreateBillingAccountRoute = createRoute({
  model: Modules.me,
  submodel: Modules.billingAccount,
  skipId: true,
  submodelPermission: 'create',
  bodySchema: billingAccountCreateBodySchema,
  responseSchema: billingAccountReadResponseSchema,
  tags: [OpenApiTags.me, OpenApiTags.billingAccount],
});
