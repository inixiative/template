/**
 * @atlas
 * @kind type
 * @partOf primitive:shared
 * @uses none
 */
export const FILTER_SOURCE_KINDS = ['endpoint', 'tenantVocabulary'] as const;

export type FilterSourceKind = (typeof FILTER_SOURCE_KINDS)[number];

export type FilterSource = {
  readonly kind: FilterSourceKind;
};

export const FILTER_SOURCE_OPENAPI_KEY = 'x-source' as const;
