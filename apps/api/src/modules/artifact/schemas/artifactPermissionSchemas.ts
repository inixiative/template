/**
 * @atlas
 * @kind schema
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { z } from '@hono/zod-openapi';
import { ArtifactPermissionScalarInputSchema, ArtifactPermissionScalarSchema } from '@template/db';
import { expiryInputSchema } from '#/lib/routeTemplates';

const fromVersionField = z.number().int().min(1).max(2_147_483_647).optional();

export const artifactPermissionCreateBodySchema = ArtifactPermissionScalarInputSchema.omit({
  artifactId: true,
}).extend({
  expiresAt: expiryInputSchema.optional(),
  fromVersion: fromVersionField,
});

export const artifactPermissionUpdateBodySchema = ArtifactPermissionScalarInputSchema.pick({
  role: true,
})
  .partial()
  .extend({
    expiresAt: expiryInputSchema.optional(),
    fromVersion: fromVersionField,
  });

export const artifactPermissionReadResponseSchema = ArtifactPermissionScalarSchema;
