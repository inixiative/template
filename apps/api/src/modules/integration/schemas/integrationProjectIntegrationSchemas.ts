/**
 * @atlas
 * @kind schema
 * @partOf feature:integrations, feature:project
 */
import { z } from '@hono/zod-openapi';
import {
  ProjectIntegrationResourceScalarSchema,
  ProjectIntegrationScalarSchema,
  ProjectScalarSchema,
} from '@template/db';
import { uuidV7Schema } from '@template/shared/utils';
import { sanitizeRequestSchema } from '#/lib/routeTemplates/utils/sanitizeRequestSchema';
import { projectCreateBodySchema } from '#/modules/project/schemas/projectSchemas';

export const projectIntegrationResourceUpsertSchema = z.object({
  integrationResourceId: uuidV7Schema,
  isIdentity: z.boolean().optional(),
});

export type ProjectIntegrationResourceUpsertInput = z.infer<
  typeof projectIntegrationResourceUpsertSchema
>;

export const integrationCreateProjectIntegrationSchema = z.object({
  projectId: uuidV7Schema.optional(),
  project: sanitizeRequestSchema(projectCreateBodySchema).optional(),
  projectIntegrationResources: z.array(projectIntegrationResourceUpsertSchema).max(200).optional(),
});

export type IntegrationCreateProjectIntegrationInput = z.infer<
  typeof integrationCreateProjectIntegrationSchema
>;

export const integrationProjectIntegrationResponseSchema = ProjectIntegrationScalarSchema.extend({
  project: ProjectScalarSchema,
  projectIntegrationResources: z.array(ProjectIntegrationResourceScalarSchema),
});
