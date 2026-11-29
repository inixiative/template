/**
 * @atlas
 * @kind schema
 * @partOf feature:integrations
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { IntegrationFamilyScalarSchema, IntegrationScalarSchema } from '@template/db';
import { Provider } from '@template/db/generated/client/enums';

export const integrationFamilyReadResponseSchema = IntegrationFamilyScalarSchema.extend({
  integrations: z.array(IntegrationScalarSchema),
  providers: z
    .array(z.nativeEnum(Provider))
    .describe("The catalog's products in this family that this app offers, in catalog order."),
});
