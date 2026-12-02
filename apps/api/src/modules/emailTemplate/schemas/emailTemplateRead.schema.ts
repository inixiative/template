/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailTemplateScalarSchema } from '@template/db';

export const emailTemplateReadResponseSchema = EmailTemplateScalarSchema;

export const emailTemplateLibraryRowSchema = EmailTemplateScalarSchema.extend({
  tier: z.enum(['own', 'inherited']),
});
