/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';

const slot = z.record(z.string(), z.unknown()).optional();

export const emailPreviewSampleDataSchema = z.strictObject({
  recipient: slot,
  sender: slot,
  data: slot,
});

export type EmailPreviewSampleData = z.infer<typeof emailPreviewSampleDataSchema>;
