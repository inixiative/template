/**
 * @atlas
 * @kind schema
 * @partOf feature:users
 * @uses infrastructure:prisma
 */
import { userResponseSchema } from '#/modules/user/schemas/userResponseSchema';

export const userPublicOmit = {
  jwtVersion: true,
  tenantPermissionRules: true,
} as const;

export const userPublicSchema = userResponseSchema.omit({ tenantPermissionRules: true }).strip();
