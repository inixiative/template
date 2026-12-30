/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 */
import { bodyScopedRoutes } from '#/modules/selfAuthorizedRoutes/bodyScoped';
import { filteredListRoutes } from '#/modules/selfAuthorizedRoutes/filteredList';
import { queryScopedRoutes } from '#/modules/selfAuthorizedRoutes/queryScoped';
import { transitionRoutes } from '#/modules/selfAuthorizedRoutes/transition';

const routesByCategory = {
  filteredList: filteredListRoutes,
  bodyScoped: bodyScopedRoutes,
  queryScoped: queryScopedRoutes,
  transition: transitionRoutes,
} as const;

export type SelfAuthorizedRouteCategory = keyof typeof routesByCategory;

export type SelfAuthorizedRouteId = {
  [Category in SelfAuthorizedRouteCategory]: keyof (typeof routesByCategory)[Category];
}[SelfAuthorizedRouteCategory];

type SelfAuthorizedRouteEntry = {
  category: SelfAuthorizedRouteCategory;
  reason: string;
};

const buildSelfAuthorizedRoutes = (): Readonly<
  Record<SelfAuthorizedRouteId, SelfAuthorizedRouteEntry>
> => {
  const entries: Record<string, SelfAuthorizedRouteEntry> = {};
  for (const [category, routes] of Object.entries(routesByCategory) as [
    SelfAuthorizedRouteCategory,
    Record<string, string>,
  ][]) {
    for (const [operationId, reason] of Object.entries(routes)) {
      if (Object.hasOwn(entries, operationId)) {
        throw new Error(
          `selfAuthorizedRoutes: duplicate operationId '${operationId}' in '${category}' and '${entries[operationId].category}'`,
        );
      }
      entries[operationId] = { category, reason };
    }
  }
  return entries as Record<SelfAuthorizedRouteId, SelfAuthorizedRouteEntry>;
};

export const selfAuthorizedRoutes = buildSelfAuthorizedRoutes();

const PUBLIC_SELF_AUTHORIZED_CATEGORIES: ReadonlySet<SelfAuthorizedRouteCategory> = new Set([
  'filteredList',
]);

export const selfAuthorizedRouteRequiresAuthentication = (id: SelfAuthorizedRouteId): boolean =>
  !PUBLIC_SELF_AUTHORIZED_CATEGORIES.has(selfAuthorizedRoutes[id].category);
