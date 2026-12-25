/**
 * @atlas
 * @kind schema
 * @partOf feature:segment
 * @uses feature:customer
 */
import { z } from '@hono/zod-openapi';
import type { LensNarrowing } from '@inixiative/json-rules';
import {
  RuleReferenceScalarSchema,
  SegmentMemberScalarSchema,
  SegmentScalarInputSchema,
  SegmentScalarSchema,
} from '@template/db';
import { idLabelledByName, lensFor } from '@template/db/lens';
import { customerRelationshipAsProviderSchema } from '#/modules/customerRelationship/schemas/customerRelationshipSchemas';
import { selectSegmentForCustomer } from '#/modules/segment/queries/segmentIncludes';

export const SEGMENT_CREATE_IMMUTABLE_FIELDS = [
  'ownerModel',
  'userId',
  'organizationId',
  'spaceId',
] as const;

export const segmentCreateBodySchema = SegmentScalarInputSchema.omit({
  ownerModel: true,
  userId: true,
  organizationId: true,
  spaceId: true,
  deletedAt: true,
}).extend({
  conditions: z
    .unknown()
    .describe('A json-rules condition over CustomerRelationship; see GET /api/v1/segment/info.'),
});

export const segmentUpdateBodySchema = segmentCreateBodySchema.partial();

export const ruleIssueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('binding'), name: z.string(), detail: z.string() }),
  z.object({ kind: z.literal('vocabulary'), detail: z.string() }),
  z.object({
    kind: z.literal('reference'),
    reference: z.object({ model: z.string(), id: z.string() }),
    detail: z.string(),
  }),
]);

export const segmentRuleReferenceSchema = RuleReferenceScalarSchema.pick({
  targetModel: true,
  targetId: true,
  targetDeletedAt: true,
});

export const segmentReadResponseSchema = SegmentScalarSchema.extend({
  ruleIssues: z.array(ruleIssueSchema),
  ruleReferences: z.array(segmentRuleReferenceSchema),
});

export const segmentMemberWithCustomerSchema = SegmentMemberScalarSchema.extend({
  customerRelationship: customerRelationshipAsProviderSchema,
});

export const segmentMembershipSchema = SegmentMemberScalarSchema.extend({
  segment: SegmentScalarSchema.pick(selectSegmentForCustomer),
});

export const segmentMembershipListFilterLens: LensNarrowing = {
  parent: lensFor('SegmentMember'),
  root: { relations: { segment: idLabelledByName } },
};

export const segmentEstimateReachBodySchema = segmentCreateBodySchema.pick({ conditions: true });

export const segmentEstimateReachResponseSchema = z.object({
  count: z.number().int().nonnegative(),
});
