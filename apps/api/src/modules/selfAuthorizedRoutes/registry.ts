/**
 * @atlas
 * @kind config
 * @partOf feature:api
 * @uses none
 */
import { authenticatedOnlyRoutes } from '#/modules/selfAuthorizedRoutes/authenticatedOnly';
import { bodyScopedRoutes } from '#/modules/selfAuthorizedRoutes/bodyScoped';
import { entitlementWriterRoutes } from '#/modules/selfAuthorizedRoutes/entitlementWriter';
import { filteredListRoutes } from '#/modules/selfAuthorizedRoutes/filteredList';
import { granteeCheckedListRoutes } from '#/modules/selfAuthorizedRoutes/granteeCheckedList';
import { rootCreateRoutes } from '#/modules/selfAuthorizedRoutes/rootCreate';
import { transitionRoutes } from '#/modules/selfAuthorizedRoutes/transition';

const routesByCategory = {
  filteredList: filteredListRoutes,
  granteeCheckedList: granteeCheckedListRoutes,
  bodyScoped: bodyScopedRoutes,
  entitlementWriter: entitlementWriterRoutes,
  transition: transitionRoutes,
  authenticatedOnly: authenticatedOnlyRoutes,
  rootCreate: rootCreateRoutes,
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
