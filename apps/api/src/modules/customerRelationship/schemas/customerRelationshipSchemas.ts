/**
 * @atlas
 * @kind schema
 * @partOf feature:customer
 * @uses infrastructure:prisma
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import { CustomerRelationshipScalarSchema } from '@template/db';
import { lensFor } from '@template/db/lens';
import { OpenApiTags } from '#/modules/openApiTags';
import { organizationPublicSchema } from '#/modules/organization/schemas/organizationPublicSchema';
import { spacePublicSchema } from '#/modules/space/schemas/spacePublicSchema';
import { userPublicSchema } from '#/modules/user/schemas/userPublicSchema';

// why: reading a relationship does not admit you to the other party, so its permission rules stay out
const partyUserSchema = userPublicSchema.nullable();
const partyOrganizationSchema = organizationPublicSchema.nullable();
const partySpaceSchema = spacePublicSchema
  .extend({ organization: organizationPublicSchema })
  .nullable();

const customerSchema = {
  customerUser: partyUserSchema,
  customerOrganization: partyOrganizationSchema,
  customerSpace: partySpaceSchema,
};

const providerSchema = {
  providerUser: partyUserSchema,
  providerOrganization: partyOrganizationSchema,
  providerSpace: partySpaceSchema,
};

// CustomerRelationship from customer's perspective (provider details expanded)
export const customerRelationshipAsCustomerSchema = CustomerRelationshipScalarSchema.extend({
  ...providerSchema,
});

// CustomerRelationship from provider's perspective (customer details expanded)
export const customerRelationshipAsProviderSchema = CustomerRelationshipScalarSchema.extend({
  ...customerSchema,
});

export const customerRelationshipReadResponseSchema = CustomerRelationshipScalarSchema.extend({
  ...customerSchema,
  ...providerSchema,
});

const partyListFilterLens = (party: 'customer' | 'provider') =>
  ({
    parent: lensFor('CustomerRelationship'),
    root: {
      picks: [`${party}Model`, 'acceptedKinds', 'createdAt', 'updatedAt'],
      relations: {
        [`${party}User`]: { picks: ['name', 'email'] },
        [`${party}Organization`]: { picks: ['name'] },
        [`${party}Space`]: {
          picks: ['name'],
          relations: { organization: { picks: ['name'] } },
        },
      },
    },
  }) satisfies LensNarrowing;

export const customerListFilterLens = partyListFilterLens('customer');

export const providerListFilterLens = partyListFilterLens('provider');

// Combined tags for CustomerRelationship routes (alphabetized)
export const customerRelationshipTags = [
  OpenApiTags.customer,
  OpenApiTags.customerRelationship,
  OpenApiTags.organization,
  OpenApiTags.provider,
  OpenApiTags.space,
  OpenApiTags.user,
] as const;
