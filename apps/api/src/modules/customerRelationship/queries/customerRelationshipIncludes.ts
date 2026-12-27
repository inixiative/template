/**
 * @atlas
 * @kind query
 * @partOf feature:customer
 * @uses none
 */
import type { Prisma } from '@template/db';

// Include customer side relations
export const includeCustomer = {
  customerUser: true,
  customerOrganization: true,
  customerSpace: {
    include: { organization: true },
  },
} as const satisfies Prisma.CustomerRelationshipInclude;

// Include provider side relations
export const includeProvider = {
  providerUser: true,
  providerOrganization: true,
  providerSpace: {
    include: { organization: true },
  },
} as const satisfies Prisma.CustomerRelationshipInclude;

// Include both sides
export const includeCustomerRelationshipParties = {
  ...includeCustomer,
  ...includeProvider,
} as const satisfies Prisma.CustomerRelationshipInclude;
