/**
 * @atlas
 * @kind query
 * @partOf feature:customer
 * @uses none
 */
import type { Prisma } from '@template/db';
import { organizationPublicOmit } from '#/modules/organization/schemas/organizationPublicSchema';
import { spacePublicOmit } from '#/modules/space/schemas/spacePublicSchema';
import { userPublicOmit } from '#/modules/user/schemas/userPublicSchema';

const publicUser = { omit: userPublicOmit } as const;
const publicOrganization = { omit: organizationPublicOmit } as const;
const publicSpace = {
  omit: spacePublicOmit,
  include: { organization: publicOrganization },
} as const;

// Include customer side relations
export const includeCustomer = {
  customerUser: publicUser,
  customerOrganization: publicOrganization,
  customerSpace: publicSpace,
} as const satisfies Prisma.CustomerRelationshipInclude;

// Include provider side relations
export const includeProvider = {
  providerUser: publicUser,
  providerOrganization: publicOrganization,
  providerSpace: publicSpace,
} as const satisfies Prisma.CustomerRelationshipInclude;

// Include both sides
export const includeCustomerRelationshipParties = {
  ...includeCustomer,
  ...includeProvider,
} as const satisfies Prisma.CustomerRelationshipInclude;
