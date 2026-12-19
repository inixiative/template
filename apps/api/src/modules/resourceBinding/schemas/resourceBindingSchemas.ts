/**
 * @atlas
 * @kind schema
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import {
  PreserveOnRevoke,
  ResourceBindingSourceModel,
  ResourceBindingTargetModel,
} from '@template/db/generated/client/enums';
import { z } from 'zod';

export const RESOURCE_BINDING_CREATE_IMMUTABLE_FIELDS = [
  'ownerModel',
  'userId',
  'organizationId',
  'spaceId',
] as const;

export const RESOURCE_BINDING_UPDATE_IMMUTABLE_FIELDS = [
  ...RESOURCE_BINDING_CREATE_IMMUTABLE_FIELDS,
  'sourceModel',
  'sourceArtifactId',
  'url',
  'targetModel',
  'targetUserId',
  'targetOrganizationId',
  'targetSpaceId',
  'targetCustomerRelationshipId',
  'bindingType',
] as const;

const httpsUrlSchema = z.url().refine((value) => new URL(value).protocol === 'https:', {
  message: 'URL must use https',
});

const jsonObjectSchema = z.record(z.string(), z.unknown());

export const resourceBindingCreateBodySchema = z.object({
  sourceModel: z.enum(ResourceBindingSourceModel),
  sourceArtifactId: z.string().min(1).nullable().optional(),
  url: httpsUrlSchema.nullable().optional(),
  targetModel: z.enum(ResourceBindingTargetModel).nullable().optional(),
  targetUserId: z.string().min(1).nullable().optional(),
  targetOrganizationId: z.string().min(1).nullable().optional(),
  targetSpaceId: z.string().min(1).nullable().optional(),
  targetCustomerRelationshipId: z.string().min(1).nullable().optional(),
  bindingType: z.string().min(1).nullable().optional(),
  order: z.number().int().min(1).optional(),
  mediaSettings: jsonObjectSchema.nullable().optional(),
  conditions: jsonObjectSchema.nullable().optional(),
  preserveOnRevoke: z.enum(PreserveOnRevoke).optional(),
});

export const resourceBindingUpdateBodySchema = z.object({
  order: z.number().int().min(1).optional(),
  mediaSettings: jsonObjectSchema.nullable().optional(),
  conditions: jsonObjectSchema.nullable().optional(),
  preserveOnRevoke: z.enum(PreserveOnRevoke).optional(),
});

export type ResourceBindingCreateBody = z.infer<typeof resourceBindingCreateBodySchema>;
export type ResourceBindingUpdateBody = z.infer<typeof resourceBindingUpdateBodySchema>;
