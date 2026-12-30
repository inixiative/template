/**
 * @atlas
 * @kind schema
 * @partOf feature:email
 * @uses none
 */
import { z } from '@hono/zod-openapi';
import { CommunicationLogScalarSchema } from '@template/db';

export const communicationLogReadLensQuerySchema = z
  .object({
    ownerModel: CommunicationLogScalarSchema.shape.ownerModel,
    userId: z.string().optional(),
    organizationId: z.string().optional(),
    spaceId: z.string().optional(),
  })
  .openapi('CommunicationLogReadLensQuery');
