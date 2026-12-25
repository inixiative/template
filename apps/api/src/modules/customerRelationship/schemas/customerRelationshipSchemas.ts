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
import { userResponseSchema } from '#/modules/user/schemas/userResponseSchema';

// why: reading a relationship does not admit you to the other party, so its permission rules stay out
const partyUserSchema = userResponseSchema.omit({ tenantPermissionRules: true }).nullable();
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

export const customerListFilterLens: LensNarrowing = {
  parent: lensFor('CustomerRelationship'),
  root: {
    relations: {
      customerUser: { picks: ['name', 'email'] },
      customerOrganization: { picks: ['name'] },
      customerSpace: { picks: ['name'] },
    },
  },
};

export const providerListFilterLens: LensNarrowing = {
  parent: lensFor('CustomerRelationship'),
  root: {
    relations: {
      providerUser: { picks: ['name', 'email'] },
      providerOrganization: { picks: ['name'] },
      providerSpace: { picks: ['name'] },
    },
  },
};

// why: without these, a search for "ada" also matches every id that contains it
export const customerListSearchPaths = [
  'customerUser.name',
  'customerUser.email',
  'customerOrganization.name',
  'customerSpace.name',
];

export const providerListSearchPaths = [
  'providerUser.name',
  'providerUser.email',
  'providerOrganization.name',
  'providerSpace.name',
];

// Combined tags for CustomerRelationship routes (alphabetized)
export const customerRelationshipTags = [
  OpenApiTags.customer,
  OpenApiTags.customerRelationship,
  OpenApiTags.organization,
  OpenApiTags.provider,
  OpenApiTags.space,
  OpenApiTags.user,
] as const;
