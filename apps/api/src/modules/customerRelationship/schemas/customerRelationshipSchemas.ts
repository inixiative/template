/**
 * @atlas
 * @kind schema
 * @partOf feature:customer
 * @uses none
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import {
  CustomerRelationshipScalarSchema,
  OrganizationScalarSchema,
  SpaceScalarSchema,
} from '@template/db';
import { lensFor } from '@template/db/lens';
import { OpenApiTags } from '#/modules/openApiTags';
import { userResponseSchema } from '#/modules/user/schemas/userResponseSchema';

// Customer side - who is the customer (User, Org, or Space)
const customerSchema = {
  customerUser: userResponseSchema.nullable(),
  customerOrganization: OrganizationScalarSchema.nullable(),
  customerSpace: SpaceScalarSchema.extend({
    organization: OrganizationScalarSchema,
  }).nullable(),
};

// Provider side - who is the provider (User, Org, or Space)
const providerSchema = {
  providerUser: userResponseSchema.nullable(),
  providerOrganization: OrganizationScalarSchema.nullable(),
  providerSpace: SpaceScalarSchema.extend({
    organization: OrganizationScalarSchema,
  }).nullable(),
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
