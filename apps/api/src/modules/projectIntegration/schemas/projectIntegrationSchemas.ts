/**
 * @atlas
 * @kind schema
 * @partOf feature:project
 * @uses feature:integrations, infrastructure:prisma
 */
import { ProjectIntegrationScalarSchema } from '@template/db';
import { integrationWithFamilySchema } from '#/modules/integration/schemas/integrationSchemas';

export const projectIntegrationResponseSchema = ProjectIntegrationScalarSchema.extend({
  integration: integrationWithFamilySchema.omit({ configuration: true }),
});
