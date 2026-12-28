/**
 * @atlas
 * @kind schema
 * @partOf feature:tenancy
 * @uses infrastructure:prisma
 */
import { SpaceScalarSchema } from '@template/db';

export const spacePublicOmit = {
  tenantPermissionRules: true,
} as const;

export const spacePublicSchema = SpaceScalarSchema.omit(spacePublicOmit).strip();
