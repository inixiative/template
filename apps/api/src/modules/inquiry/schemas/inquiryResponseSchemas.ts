/**
 * @atlas
 * @kind schema
 * @partOf feature:inquiry
 * @uses feature:auditLogs
 */
import { z } from '@hono/zod-openapi';
import {
  InquiryScalarSchema,
  OrganizationUserScalarSchema,
  ProjectScalarSchema,
  SpaceUserScalarSchema,
  TokenScalarSchema,
} from '@template/db';
import { auditLogResponseSchema } from '#/modules/admin/auditLog/schemas/auditLogResponseSchema';
import { integrationWithFamilySchema } from '#/modules/integration/schemas/integrationSchemas';
import { organizationPublicSchema } from '#/modules/organization/schemas/organizationPublicSchema';
import { spacePublicSchema } from '#/modules/space/schemas/spacePublicSchema';
import { userPublicSchema } from '#/modules/user/schemas/userPublicSchema';

const tokenPartySchema = TokenScalarSchema.omit({ keyHash: true }).nullable();

const bothSides = {
  sourceUser: userPublicSchema.nullable(),
  sourceOrganization: organizationPublicSchema.nullable(),
  sourceSpace: spacePublicSchema.nullable(),
  sourceIntegration: integrationWithFamilySchema.nullable(),
  sourceToken: tokenPartySchema,
  sourceProject: ProjectScalarSchema.nullable(),
  targetUser: userPublicSchema.nullable(),
  targetOrganization: organizationPublicSchema.nullable(),
  targetSpace: spacePublicSchema.nullable(),
  targetOrganizationUser: OrganizationUserScalarSchema.nullable(),
  targetSpaceUser: SpaceUserScalarSchema.nullable(),
  targetIntegration: integrationWithFamilySchema.nullable(),
  targetToken: tokenPartySchema,
  targetProject: ProjectScalarSchema.nullable(),
  auditLogsAsSubject: z.array(auditLogResponseSchema),
};

export const inquiryResponseSchema = InquiryScalarSchema.extend(bothSides).openapi('InquiryItem');
