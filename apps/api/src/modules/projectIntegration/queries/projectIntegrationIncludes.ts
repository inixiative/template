/**
 * @atlas
 * @kind query
 * @partOf feature:project
 * @uses feature:integrations
 */
import type { Prisma } from '@template/db';
import { includeIntegrationFamily } from '#/modules/integration/queries/integrationIncludes';

// why: whoever reads the project may not be allowed to read the integration itself
export const includeProjectIntegrationResponse = {
  integration: { include: includeIntegrationFamily, omit: { configuration: true } },
} as const satisfies Prisma.ProjectIntegrationInclude;
