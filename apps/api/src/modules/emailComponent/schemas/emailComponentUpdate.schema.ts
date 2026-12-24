/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { EmailComponentScalarInputSchema } from '@template/db';

export const emailComponentUpdateBodySchema = EmailComponentScalarInputSchema.pick({
  mjml: true,
  inheritToSpaces: true,
})
  .partial()
  .openapi('EmailComponentUpdateBody');
