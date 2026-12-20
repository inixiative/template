/**
 * @atlas
 * @kind registry
 * @partOf feature:files, primitive:shared
 * @uses none
 */
import { type ArtifactKind, normalizedContentType } from '@template/shared/artifact';

export const RESOURCE_BINDING_TARGET_MODELS = [
  'User',
  'OrganizationUser',
  'Organization',
  'Space',
  'SpaceUser',
  'CustomerRelationship',
] as const;

export type ResourceBindingTargetModelName = (typeof RESOURCE_BINDING_TARGET_MODELS)[number];

export type ResourceBindingCardinality = 'single' | 'many';

export type ResourceBindingAccepts = {
  readonly kinds: readonly ArtifactKind[];
  readonly contentTypePrefixes?: readonly string[];
  readonly allowUrl: boolean;
};

export type ResourceBindingTypeDefinition = {
  readonly targetModels: readonly ResourceBindingTargetModelName[];
  readonly cardinality: ResourceBindingCardinality;
  readonly accepts: ResourceBindingAccepts;
  readonly requiresPublic: boolean;
};

export const RESOURCE_BINDING_TYPES = {
  avatar: {
    targetModels: ['User', 'OrganizationUser', 'SpaceUser'],
    cardinality: 'single',
    accepts: { kinds: ['file'], contentTypePrefixes: ['image/'], allowUrl: true },
    requiresPublic: true,
  },
  logo: {
    targetModels: ['Organization', 'Space'],
    cardinality: 'single',
    accepts: { kinds: ['file'], contentTypePrefixes: ['image/'], allowUrl: true },
    requiresPublic: true,
  },
  banner: {
    targetModels: ['Organization', 'Space'],
    cardinality: 'single',
    accepts: { kinds: ['file'], contentTypePrefixes: ['image/'], allowUrl: true },
    requiresPublic: true,
  },

  // ==========================================================================
  // TEMPLATE ABOVE — Add app-specific binding types below
  // ==========================================================================
} as const satisfies Record<string, ResourceBindingTypeDefinition>;

export type ResourceBindingType = keyof typeof RESOURCE_BINDING_TYPES;

const bindingDefinitions: Record<string, ResourceBindingTypeDefinition> = RESOURCE_BINDING_TYPES;

export const resourceBindingTypeDefinition = (
  bindingType: string,
): ResourceBindingTypeDefinition | null =>
  Object.hasOwn(bindingDefinitions, bindingType) ? (bindingDefinitions[bindingType] ?? null) : null;

export const publicResourceBindingTypes: readonly ResourceBindingType[] = (
  Object.keys(RESOURCE_BINDING_TYPES) as ResourceBindingType[]
).filter((bindingType) => RESOURCE_BINDING_TYPES[bindingType].requiresPublic);

export const isHttpsUrl = (value: string): boolean =>
  URL.canParse(value) && new URL(value).protocol === 'https:';

export const isResourceBindingContentTypeAllowed = (
  definition: ResourceBindingTypeDefinition,
  contentType: string,
): boolean => {
  const prefixes = definition.accepts.contentTypePrefixes;
  if (!prefixes || prefixes.length === 0) return true;
  const normalized = normalizedContentType(contentType);
  return prefixes.some((prefix) => normalized.startsWith(prefix.toLowerCase()));
};
