/**
 * @atlas
 * @kind schema
 * @partOf feature:auditLogs, superadmin
 * @uses none
 */
import { AuditLogScalarSchema, type Prisma, TokenScalarSchema } from '@template/db';
import {
  organizationPublicOmit,
  organizationPublicSchema,
} from '#/modules/organization/schemas/organizationPublicSchema';
import { spacePublicOmit, spacePublicSchema } from '#/modules/space/schemas/spacePublicSchema';
import { userPublicOmit, userPublicSchema } from '#/modules/user/schemas/userPublicSchema';

const auditActorTokenSchema = TokenScalarSchema.omit({ keyHash: true }).strip();

export const includeAuditLogResponse = {
  actorUser: { omit: userPublicOmit },
  actorSpoofUser: { omit: userPublicOmit },
  actorToken: { omit: { keyHash: true } },
  contextOrganization: { omit: organizationPublicOmit },
  contextSpace: { omit: spacePublicOmit },
} as const satisfies Prisma.AuditLogInclude;

export const auditLogResponseSchema = AuditLogScalarSchema.extend({
  actorUser: userPublicSchema.nullable(),
  actorSpoofUser: userPublicSchema.nullable(),
  actorToken: auditActorTokenSchema.nullable(),
  contextOrganization: organizationPublicSchema.nullable(),
  contextSpace: spacePublicSchema.nullable(),
});
