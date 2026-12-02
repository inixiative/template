/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { EmailTemplateScalarInputSchema } from '@template/db';
import { emailDraftBodySchema } from '#/modules/emailTemplate/schemas/emailDraft.schema';

export const adminEmailTemplatePreviewBodySchema = emailDraftBodySchema
  .extend(
    EmailTemplateScalarInputSchema.pick({
      ownerModel: true,
      organizationId: true,
      spaceId: true,
      userId: true,
    }).partial().shape,
  )
  .openapi('AdminEmailTemplatePreviewBody');

export const emailTemplatePreflightFindingSchema = z
  .object({
    code: z.string(),
    severity: z.enum(['error', 'warning']),
    message: z.string(),
    location: z.string().optional(),
    ranges: z.array(z.object({ from: z.number(), to: z.number() })).optional(),
    target: z.enum(['subject', 'previewText', 'email']).optional(),
  })
  .openapi('EmailTemplatePreflightFinding');

export const emailTemplatePreviewResponseSchema = z
  .object({
    html: z.string(),
    subject: z.string(),
    previewText: z.string(),
    findings: z.array(emailTemplatePreflightFindingSchema),
    summary: z.object({ errors: z.number(), warnings: z.number() }),
  })
  .openapi('EmailTemplatePreview');
