/**
 * @atlas
 * @kind schema
 * @partOf feature:email, superadmin
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { PLATFORM_EMAIL_OWNER_MODELS } from '@template/email/render/platformEmailOwnerModels';
import { emailTemplateCreateBodySchema } from '#/modules/emailTemplate/schemas/emailTemplateCreate.schema';

export const adminEmailTemplateCreateBodySchema = emailTemplateCreateBodySchema
  .extend({ ownerModel: z.enum(PLATFORM_EMAIL_OWNER_MODELS) })
  .openapi('AdminEmailTemplateCreateBody');
