/**
 * @atlas
 * @kind query
 * @partOf feature:project
 * @uses feature:integrations
 */
import type { Prisma } from '@template/db';
import { includeIntegrationFamily } from '#/modules/integration/queries/integrationIncludes';

export const selectIntegrationUserForProject = {
  id: true,
  name: true,
} as const satisfies Prisma.UserSelect;

// why: whoever reads the project may not be allowed to read the integration itself
export const includeProjectIntegrationResponse = {
  integration: {
    include: {
      ...includeIntegrationFamily,
      user: { select: selectIntegrationUserForProject },
    },
    omit: { configuration: true },
  },
} as const satisfies Prisma.ProjectIntegrationInclude;
