/**
 * @atlas
 * @kind schema
 * @partOf feature:project
 * @uses feature:integrations, infrastructure:prisma
 */
import { ProjectIntegrationScalarSchema, UserScalarSchema } from '@template/db';
import { integrationWithFamilySchema } from '#/modules/integration/schemas/integrationSchemas';
import { selectIntegrationUserForProject } from '#/modules/projectIntegration/queries/projectIntegrationIncludes';

export const projectIntegrationResponseSchema = ProjectIntegrationScalarSchema.extend({
  integration: integrationWithFamilySchema.omit({ configuration: true }).extend({
    user: UserScalarSchema.pick(selectIntegrationUserForProject).nullable(),
  }),
});
