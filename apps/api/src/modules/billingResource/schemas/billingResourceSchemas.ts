/**
 * @atlas
 * @kind schema
 * @partOf feature:billing
 * @uses infrastructure:prisma
 */
import { z } from '@hono/zod-openapi';
import { BillingResourceScalarSchema } from '@template/db';
import { BillingResourceResourceModel } from '@template/db/generated/client/enums';
import { uuidV7Schema } from '@template/shared/utils';

export const billingResourceReadResponseSchema = BillingResourceScalarSchema;

export const billingResourceCreateBodySchema = z.object({
  billingAccountId: uuidV7Schema,
  resourceModel: z.enum(BillingResourceResourceModel),
  resourceOrganizationId: uuidV7Schema.optional(),
  resourceSpaceId: uuidV7Schema.optional(),
  resourceUserId: uuidV7Schema.optional(),
  resourceProjectId: uuidV7Schema.optional(),
  resourceProjectIntegrationId: uuidV7Schema.optional(),
});

export type BillingResourceCreateInput = z.infer<typeof billingResourceCreateBodySchema>;
