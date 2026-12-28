/**
 * @atlas
 * @kind query
 * @partOf feature:inquiry
 * @uses feature:auditLogs
 */
import type { Prisma } from '@template/db';
import { includeAuditLogResponse } from '#/modules/admin/auditLog/schemas/auditLogResponseSchema';
import { includeIntegrationFamily } from '#/modules/integration/queries/integrationIncludes';
import { organizationPublicOmit } from '#/modules/organization/schemas/organizationPublicSchema';
import { spacePublicOmit } from '#/modules/space/schemas/spacePublicSchema';
import { userPublicOmit } from '#/modules/user/schemas/userPublicSchema';

const includeAuditLogNested = {
  include: includeAuditLogResponse,
  orderBy: { id: 'asc' },
} as const satisfies Prisma.AuditLogFindManyArgs;

const withoutKeyHash = { omit: { keyHash: true } } as const;
const publicUser = { omit: userPublicOmit } as const;
const publicOrganization = { omit: organizationPublicOmit } as const;
const publicSpace = { omit: spacePublicOmit } as const;

// why: a list row shows who it acts on from either side: the party and every owner above it
const includeBothSides = {
  sourceUser: publicUser,
  sourceOrganization: publicOrganization,
  sourceSpace: publicSpace,
  sourceIntegration: { include: includeIntegrationFamily },
  sourceToken: withoutKeyHash,
  sourceProject: true,
  targetUser: publicUser,
  targetOrganization: publicOrganization,
  targetSpace: publicSpace,
  targetOrganizationUser: true,
  targetSpaceUser: true,
  targetIntegration: { include: includeIntegrationFamily },
  targetToken: withoutKeyHash,
  targetProject: true,
} as const satisfies Prisma.InquiryInclude;

export const includeInquiryResponse = {
  ...includeBothSides,
  auditLogsAsSubject: includeAuditLogNested,
} as const satisfies Prisma.InquiryInclude;
