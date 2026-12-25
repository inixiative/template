/**
 * @atlas
 * @kind schema
 * @partOf feature:billing
 * @uses infrastructure:prisma
 */
import { z } from '@hono/zod-openapi';
import { BillingAccountScalarSchema } from '@template/db';
import { BillingAccountSharing, BillingAccountStatus } from '@template/db/generated/client/enums';
import { uuidV7Schema } from '@template/shared/utils';
import { BILLABLE_MODELS } from '#/modules/billingAccount/lib/billableModels';

export const billingAccountReadResponseSchema = BillingAccountScalarSchema.omit({
  externalCustomerId: true,
}).strip();

export const billingAccountCreateBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  billingEmail: z.email().max(320),
  isDefault: z.boolean().optional(),
  sharing: z.enum(BillingAccountSharing).optional(),
});

export type CreateBillingAccountInput = z.infer<typeof billingAccountCreateBodySchema>;

export const billingAccountUpdateBodySchema = billingAccountCreateBodySchema.partial();

const httpUrlSchema = z.url({ protocol: /^https?$/ });

export const billingAccountCreateSetupSessionBodySchema = z.object({
  successUrl: httpUrlSchema,
  returnUrl: httpUrlSchema,
});

export const billingAccountCreatePortalSessionBodySchema = z.object({
  returnUrl: httpUrlSchema,
});

export const billingSessionResponseSchema = z.object({
  url: z.url(),
});

export const billingAccountResolveResponseSchema = z.object({
  status: z.enum(BillingAccountStatus).nullable(),
  source: z.enum(['billingResource', 'ownerDefault']).nullable(),
  resolvedFromModel: z.enum(BILLABLE_MODELS).nullable(),
  billingResourceId: uuidV7Schema.nullable(),
  billingAccount: billingAccountReadResponseSchema.nullable(),
});

export type ResolvedBillingAccountResponse = z.input<typeof billingAccountResolveResponseSchema>;
