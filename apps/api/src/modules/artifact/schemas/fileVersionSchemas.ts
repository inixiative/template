/**
 * @atlas
 * @kind schema
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:storage
 */
import { z } from '@hono/zod-openapi';
import { FileVersionScalarSchema } from '@template/db';
import { contentTypeSchema, FILE_MAX_BYTES, sha256Schema } from '@template/shared/artifact';
import { presignedGetSchema, presignedPostSchema } from '#/lib/storage';

const fileVersionDescriptionSchema = z.string().trim().max(1000).nullish();

export const fileVersionReadResponseSchema = FileVersionScalarSchema.omit({ key: true });

export const fileVersionCreateBodySchema = z.object({
  contentType: contentTypeSchema,
  size: z.number().int().min(1).max(FILE_MAX_BYTES),
  description: fileVersionDescriptionSchema,
});

export const fileVersionCreateResponseSchema = z.object({
  fileVersion: fileVersionReadResponseSchema,
  upload: presignedPostSchema,
});

export const fileVersionConfirmBodySchema = z.object({
  sha256: sha256Schema.optional(),
});

export const fileVersionRevertBodySchema = z.object({
  description: fileVersionDescriptionSchema,
});

export const fileDownloadQuerySchema = z.object({
  disposition: z.enum(['inline', 'attachment']).default('attachment'),
});

export const fileDownloadResponseSchema = presignedGetSchema.extend({
  version: z.number().int(),
  contentType: z.string(),
  size: z.number().int(),
  sha256: sha256Schema.nullable(),
  name: z.string(),
});
