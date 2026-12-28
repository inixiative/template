/**
 * @atlas
 * @kind schema
 * @partOf feature:tenancy
 * @uses infrastructure:prisma
 */
import { OrganizationScalarSchema } from '@template/db';

export const organizationPublicOmit = {
  tenantPermissionRules: true,
} as const;

export const organizationPublicSchema =
  OrganizationScalarSchema.omit(organizationPublicOmit).strip();
