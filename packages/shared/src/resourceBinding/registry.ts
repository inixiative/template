/**
 * @atlas
 * @kind registry
 * @partOf feature:files, primitive:shared
 * @uses none
 */
import { type ArtifactKind, normalizedContentType } from '@template/shared/artifact';

export const RESOURCE_BINDING_RESOURCES = ['User', 'Organization', 'Space'] as const;

export type ResourceBindingResource = (typeof RESOURCE_BINDING_RESOURCES)[number];

export type ResourceBindingCardinality = 'single' | 'many';

export type ResourceBindingAccepts = {
  readonly kinds: readonly ArtifactKind[];
  readonly contentTypePrefixes?: readonly string[];
  readonly allowUrl: boolean;
};

export type ResourceBindingTypeDefinition = {
  readonly resources: readonly ResourceBindingResource[];
  readonly cardinality: ResourceBindingCardinality;
  readonly accepts: ResourceBindingAccepts;
  readonly requiresPublic: boolean;
  readonly systemManaged?: boolean;
};

export const RESOURCE_BINDING_TYPES = {
  avatar: {
    resources: ['User'],
    cardinality: 'single',
    accepts: { kinds: ['file'], contentTypePrefixes: ['image/'], allowUrl: true },
    requiresPublic: true,
  },
  logo: {
    resources: ['Organization', 'Space'],
    cardinality: 'single',
    accepts: { kinds: ['file'], contentTypePrefixes: ['image/'], allowUrl: true },
    requiresPublic: true,
  },
  banner: {
    resources: ['Organization', 'Space'],
    cardinality: 'single',
    accepts: { kinds: ['file'], contentTypePrefixes: ['image/'], allowUrl: true },
    requiresPublic: true,
  },
  tracking: {
    resources: ['User', 'Organization', 'Space'],
    cardinality: 'many',
    accepts: { kinds: ['file', 'folder'], allowUrl: false },
    requiresPublic: false,
    systemManaged: true,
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
  Object.hasOwn(bindingDefinitions, bindingType) ? bindingDefinitions[bindingType]! : null;

export const publicResourceBindingTypes: readonly ResourceBindingType[] = (
  Object.keys(RESOURCE_BINDING_TYPES) as ResourceBindingType[]
).filter((bindingType) => RESOURCE_BINDING_TYPES[bindingType].requiresPublic);

export const isResourceBindingContentTypeAllowed = (
  definition: ResourceBindingTypeDefinition,
  contentType: string,
): boolean => {
  const prefixes = definition.accepts.contentTypePrefixes;
  if (!prefixes || prefixes.length === 0) return true;
  const normalized = normalizedContentType(contentType);
  return prefixes.some((prefix) => normalized.startsWith(prefix.toLowerCase()));
};
