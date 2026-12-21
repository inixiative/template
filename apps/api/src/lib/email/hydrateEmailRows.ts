/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailOwnerModel } from '@template/db/generated/client/client';
import { EmailRenderError } from '@template/email/errors/EmailRenderError';
import { ParseBlocksError } from '@template/email/errors/ParseBlocksError';
import {
  type EmailOwnerRef,
  fetchComponentsThroughOwnerCascade,
  hydrateEmailComponentTags,
  type OwnerScope,
  ownerScopeOfRow,
} from '@template/email/render';
import { LogScope, log } from '@template/shared/logger';

type HydratableEmailRow = {
  id: string;
  slug: string;
  locale: string;
  mjml: string;
  componentSlugs: string[];
  ownerModel: EmailOwnerModel;
  organizationId: string | null;
  spaceId: string | null;
  userId: string | null;
};

type CachedComponent = { mjml: string; componentSlugs: string[] } | null;

const scopeKeyOf = (scope: OwnerScope): string =>
  `${scope.ownerModel}:${scope.organizationId ?? ''}:${scope.spaceId ?? ''}:${scope.userId ?? ''}:${scope.locale}`;

const prefetchLaneComponents = async (
  rootSlugs: string[],
  scope: OwnerScope,
): Promise<Map<string, CachedComponent>> => {
  const resolved = new Map<string, CachedComponent>();
  let frontier = [...new Set(rootSlugs)];

  while (frontier.length) {
    const fetched = await fetchComponentsThroughOwnerCascade(frontier, scope);
    const next = new Set<string>();
    for (const slug of frontier) {
      const row = fetched[slug] ?? null;
      resolved.set(slug, row ? { mjml: row.mjml, componentSlugs: row.componentSlugs ?? [] } : null);
      if (row) {
        for (const childSlug of row.componentSlugs ?? []) {
          if (!resolved.has(childSlug)) next.add(childSlug);
        }
      }
    }
    frontier = [...next];
  }

  return resolved;
};

const hydrateOneInLane = async <T extends HydratableEmailRow>(
  row: T,
  scope: OwnerScope,
  resolved: Map<string, CachedComponent>,
): Promise<T> => {
  try {
    const mjml = await hydrateEmailComponentTags(row.mjml, async (slugs) => {
      const missing = slugs.filter((slug) => !resolved.has(slug));
      if (missing.length) {
        const fetched = await fetchComponentsThroughOwnerCascade(missing, scope);
        for (const slug of missing) {
          const component = fetched[slug] ?? null;
          resolved.set(
            slug,
            component
              ? { mjml: component.mjml, componentSlugs: component.componentSlugs ?? [] }
              : null,
          );
        }
      }
      const out: Record<string, string | undefined> = Object.create(null);
      for (const slug of slugs) out[slug] = resolved.get(slug)?.mjml;
      return out;
    });
    return { ...row, mjml };
  } catch (error) {
    if (error instanceof EmailRenderError || error instanceof ParseBlocksError) {
      log.warn(
        `Skipped hydrating email row "${row.slug}" (${row.id}): ${error.message}`,
        LogScope.email,
      );
      return row;
    }
    throw error;
  }
};

/**
 * Hydrates stored decomposed `mjml` for a batch of `EmailTemplate` or `EmailComponent` rows,
 * prefetching transitive component bodies once per `(owner, locale)` lane. When `scopeOverride`
 * is provided (e.g. a Space listing its effective library), inherited rows hydrate in the
 * caller's scope so lower-tier component overrides appear inline.
 */
export const hydrateEmailRows = async <T extends HydratableEmailRow>(
  rows: T[],
  scopeOverride?: EmailOwnerRef,
): Promise<T[]> => {
  if (!rows.length) return [];

  const lanes = new Map<string, { scope: OwnerScope; indexes: number[] }>();
  rows.forEach((row, index) => {
    const scope: OwnerScope = scopeOverride
      ? { ...scopeOverride, locale: row.locale }
      : ownerScopeOfRow(row);
    const key = scopeKeyOf(scope);
    const lane = lanes.get(key);
    if (lane) lane.indexes.push(index);
    else lanes.set(key, { scope, indexes: [index] });
  });

  const hydrated: T[] = [...rows];
  await Promise.all(
    [...lanes.values()].map(async ({ scope, indexes }) => {
      const laneRows = indexes.map((index) => rows[index]!);
      const resolved = await prefetchLaneComponents(
        laneRows.flatMap((row) => row.componentSlugs ?? []),
        scope,
      );
      const out = await Promise.all(laneRows.map((row) => hydrateOneInLane(row, scope, resolved)));
      out.forEach((row, position) => {
        hydrated[indexes[position]!] = row;
      });
    }),
  );

  return hydrated;
};

export const hydrateEmailRow = async <T extends HydratableEmailRow>(
  row: T,
  scopeOverride?: EmailOwnerRef,
): Promise<T> => (await hydrateEmailRows([row], scopeOverride))[0]!;
