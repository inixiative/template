/**
 * @atlas
 * @kind schema
 * @partOf feature:tenancy
 * @uses infrastructure:prisma
 */
import { OrganizationScalarSchema } from '@template/db';

export const organizationPublicSchema = OrganizationScalarSchema.omit({
  tenantPermissionRules: true,
}).strip();
