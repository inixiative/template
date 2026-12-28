/**
 * @atlas
 * @kind schema
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import {
  ArtifactScalarSchema,
  OrganizationScalarSchema,
  ResourceBindingScalarInputSchema,
  ResourceBindingScalarSchema,
  SpaceScalarSchema,
  UserScalarSchema,
} from '@template/db';
import { labelledId, lensFor } from '@template/db/lens';
import { z } from 'zod';
import {
  selectResourceBindingSourceArtifact,
  selectResourceBindingTarget,
} from '#/modules/resourceBinding/queries/resourceBindingIncludes';

const jsonObjectSchema = z.record(z.string(), z.unknown());

export const resourceBindingCreateBodySchema = ResourceBindingScalarInputSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  ownerModel: true,
  userId: true,
  organizationId: true,
  spaceId: true,
  sourceDeletedAt: true,
  isUnique: true,
}).extend({
  sourceArtifactId: z.string().min(1).nullable().optional(),
  targetUserId: z.string().min(1).nullable().optional(),
  targetOrganizationId: z.string().min(1).nullable().optional(),
  targetSpaceId: z.string().min(1).nullable().optional(),
  targetCustomerRelationshipId: z.string().min(1).nullable().optional(),
  bindingType: z.string().min(1).nullable().optional(),
  order: z.number().int().min(1).optional(),
  mediaSettings: jsonObjectSchema.nullable().optional(),
  conditions: jsonObjectSchema.nullable().optional(),
});

export const resourceBindingUpdateBodySchema = resourceBindingCreateBodySchema
  .pick({
    order: true,
    mediaSettings: true,
    conditions: true,
    preserveOnRevoke: true,
    readAccess: true,
  })
  .partial();

export const resourceBindingResponseSchema = ResourceBindingScalarSchema.extend({
  sourceArtifact: ArtifactScalarSchema.pick(selectResourceBindingSourceArtifact).nullable(),
  targetUser: UserScalarSchema.pick(selectResourceBindingTarget).nullable(),
  targetOrganization: OrganizationScalarSchema.pick(selectResourceBindingTarget).nullable(),
  targetSpace: SpaceScalarSchema.pick(selectResourceBindingTarget).nullable(),
});

export const resourceBindingListFilterLens: LensNarrowing = {
  parent: lensFor('ResourceBinding'),
  root: {
    picks: ['bindingType', 'sourceModel', 'targetModel', 'preserveOnRevoke', 'readAccess'],
    relations: {
      sourceArtifact: labelledId(),
      targetUser: labelledId(),
      targetOrganization: labelledId(),
      targetSpace: labelledId(),
    },
  },
};

export type ResourceBindingCreateBody = z.infer<typeof resourceBindingCreateBodySchema>;
export type ResourceBindingUpdateBody = z.infer<typeof resourceBindingUpdateBodySchema>;
