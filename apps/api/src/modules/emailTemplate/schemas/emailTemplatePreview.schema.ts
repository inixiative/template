/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';

export const emailTemplatePreviewResponseSchema = z
  .object({
    html: z.string(),
    subject: z.string(),
    previewText: z.string(),
    fromName: z.string(),
    renderWarnings: z.array(z.string()),
  })
  .openapi('EmailTemplatePreview');
