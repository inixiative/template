/**
 * @atlas
 * @kind query
 * @partOf feature:project
 * @uses none
 */
import type { Prisma } from '@template/db';

export const selectIntegrationForProject = {
  id: true,
  name: true,
  provider: true,
  ownerModel: true,
  userId: true,
  organizationId: true,
  spaceId: true,
} as const satisfies Prisma.IntegrationSelect;

export const selectIntegrationUserForProject = {
  id: true,
  name: true,
} as const satisfies Prisma.UserSelect;

export const includeIntegrationForProject = {
  integration: {
    select: {
      ...selectIntegrationForProject,
      user: { select: selectIntegrationUserForProject },
    },
  },
} as const satisfies Prisma.ProjectIntegrationInclude;
