/**
 * @atlas
 * @kind schema
 * @partOf feature:tenancy
 * @uses infrastructure:prisma
 */
import { SpaceScalarSchema } from '@template/db';

export const spacePublicSchema = SpaceScalarSchema.omit({ tenantPermissionRules: true }).strip();
