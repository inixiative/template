/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailComponentScalarSchema } from '@template/db';

export const emailComponentReadResponseSchema = EmailComponentScalarSchema;

export const emailComponentLibraryRowSchema = EmailComponentScalarSchema.extend({
  ownership: z.enum(['own', 'inherited']),
});
