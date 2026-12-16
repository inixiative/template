/**
 * @atlas
 * @kind schema
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import { ResourceBindingSourceModel } from '@template/db/generated/client/enums';
import { z } from 'zod';

export const RESOURCE_BINDING_CREATE_IMMUTABLE_FIELDS = [
  'resourceModel',
  'resourceOrganizationId',
  'resourceSpaceId',
  'resourceUserId',
  'resourceCustomerRelationshipId',
] as const;

export const RESOURCE_BINDING_UPDATE_IMMUTABLE_FIELDS = [
  'bindingType',
  ...RESOURCE_BINDING_CREATE_IMMUTABLE_FIELDS,
] as const;

const httpsUrlSchema = z.url().refine((value) => new URL(value).protocol === 'https:', {
  message: 'URL must use https',
});

export const resourceBindingCreateBodySchema = z.object({
  bindingType: z.string().min(1),
  sourceModel: z.enum(ResourceBindingSourceModel),
  sourceArtifactId: z.string().min(1).nullable().optional(),
  url: httpsUrlSchema.nullable().optional(),
  order: z.number().int().min(1).optional(),
  media: z.record(z.string(), z.unknown()).nullable().optional(),
  conditions: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const resourceBindingUpdateBodySchema = resourceBindingCreateBodySchema
  .omit({ bindingType: true })
  .partial();

export type ResourceBindingCreateBody = z.infer<typeof resourceBindingCreateBodySchema>;
export type ResourceBindingUpdateBody = z.infer<typeof resourceBindingUpdateBodySchema>;
