/**
 * @atlas
 * @kind schema
 * @partOf feature:files
 * @uses infrastructure:prisma, infrastructure:storage
 */
import { z } from '@hono/zod-openapi';
import type { LensNarrowing } from '@inixiative/json-rules';
import { FileVersionScalarSchema } from '@template/db';
import { lensFor } from '@template/db/lens';
import { contentTypeSchema, FILE_MAX_BYTES, sha256Schema } from '@template/shared/artifact';
import { presignedGetSchema, presignedPostSchema } from '#/lib/storage';

export const fileVersionReadResponseSchema = FileVersionScalarSchema.omit({ key: true });

export const fileVersionCreateBodySchema = z.object({
  contentType: contentTypeSchema,
  size: z.number().int().min(1).max(FILE_MAX_BYTES),
});

export const fileVersionCreateResponseSchema = z.object({
  fileVersion: fileVersionReadResponseSchema,
  upload: presignedPostSchema,
});

export const fileVersionConfirmBodySchema = z.object({
  version: z.number().int().min(1),
  sha256: sha256Schema.optional(),
});

export const fileVersionRevertBodySchema = z.object({
  version: z.number().int().min(1),
});

export const artifactDownloadQuerySchema = z.object({
  version: z.coerce.number().int().min(1).optional(),
  disposition: z.enum(['inline', 'attachment']).default('attachment'),
});

export const artifactDownloadResponseSchema = presignedGetSchema.extend({
  version: z.number().int(),
  contentType: z.string(),
  size: z.number().int(),
  sha256: sha256Schema.nullable(),
  name: z.string(),
});

export const fileVersionListFilterLens: LensNarrowing = {
  parent: lensFor('FileVersion'),
  root: { omits: ['deletedAt', 'key'] },
};
