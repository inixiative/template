/**
 * @atlas
 * @kind schema
 * @partOf feature:project
 */
import { z } from '@hono/zod-openapi';
import {
  IntegrationScalarSchema,
  ProjectIntegrationScalarSchema,
  ProjectScalarInputSchema,
  ProjectScalarSchema,
  UserScalarSchema,
} from '@template/db';
import {
  selectIntegrationForProject,
  selectIntegrationUserForProject,
} from '#/modules/project/queries/projectIncludes';

export const PROJECT_IMMUTABLE_FIELDS = [
  'ownerModel',
  'userId',
  'organizationId',
  'spaceId',
] as const;

export const projectCreateBodySchema = ProjectScalarInputSchema.omit({
  ownerModel: true,
  userId: true,
  organizationId: true,
  spaceId: true,
}).extend({
  name: z.string().trim().min(1).max(120),
});

export const projectUpdateBodySchema = projectCreateBodySchema.partial();

export const projectReadResponseSchema = ProjectScalarSchema;

// why: whoever reads a project may not read every integration linked to it, so only what names one is sent.
export const projectProjectIntegrationResponseSchema = ProjectIntegrationScalarSchema.extend({
  integration: IntegrationScalarSchema.pick(selectIntegrationForProject).extend({
    user: UserScalarSchema.pick(selectIntegrationUserForProject).nullable(),
  }),
});
