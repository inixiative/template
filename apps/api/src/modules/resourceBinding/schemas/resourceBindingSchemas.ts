/**
 * @atlas
 * @kind schema
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import type { LensNarrowing } from '@inixiative/json-rules';
import { ResourceBindingScalarInputSchema } from '@template/db';
import { lensFor } from '@template/db/lens';
import { isHttpsUrl } from '@template/shared/resourceBinding';
import { z } from 'zod';

const httpsUrlSchema = z.string().refine(isHttpsUrl, {
  message: 'URL must be a valid https URL',
});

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
}).extend({
  sourceArtifactId: z.string().min(1).nullable().optional(),
  url: httpsUrlSchema.nullable().optional(),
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
  })
  .partial();

export const resourceBindingListFilterLens: LensNarrowing = {
  parent: lensFor('ResourceBinding'),
  root: {
    picks: [
      'bindingType',
      'sourceModel',
      'sourceArtifactId',
      'targetModel',
      'targetUserId',
      'targetOrganizationId',
      'targetSpaceId',
      'preserveOnRevoke',
    ],
  },
};

export type ResourceBindingCreateBody = z.infer<typeof resourceBindingCreateBodySchema>;
export type ResourceBindingUpdateBody = z.infer<typeof resourceBindingUpdateBodySchema>;
