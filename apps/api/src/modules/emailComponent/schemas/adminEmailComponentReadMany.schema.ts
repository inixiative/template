/**
 * @atlas
 * @kind schema
 * @partOf feature:email, superadmin
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { PLATFORM_EMAIL_OWNER_MODELS } from '@template/email/render/platformEmailOwnerModels';

export const adminEmailComponentReadManyQuerySchema = z.object({
  ownerModel: z.enum(PLATFORM_EMAIL_OWNER_MODELS).default('default'),
});
