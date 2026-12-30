/**
 * @atlas
 * @kind constants
 * @partOf primitive:shared
 * @uses none
 */
export const ROUTE_NAMESPACES = ['admin', 'internal'] as const;

export type RouteNamespace = (typeof ROUTE_NAMESPACES)[number];

export const isRouteNamespace = (value: unknown): value is RouteNamespace =>
  typeof value === 'string' && (ROUTE_NAMESPACES as readonly string[]).includes(value);
