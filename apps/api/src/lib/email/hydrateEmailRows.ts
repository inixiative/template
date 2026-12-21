/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailOwnerModel } from '@template/db/generated/client/client';
import {
  type EmailOwnerRef,
  hydrateEmailComponentTags,
  makeCascadeHydrateBodyResolver,
  type OwnerScope,
  ownerScopeKey,
  ownerScopeOfRow,
} from '@template/email/render';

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

/**
 * Hydrates stored decomposed `mjml` for a batch of `EmailTemplate` or `EmailComponent` rows,
 * sharing one memoized component-cascade resolver per `(owner, locale)` owner scope. When
 * `scopeOverride` is provided (e.g. a Space listing its library), inherited rows hydrate in the
 * caller's scope so lower-tier component overrides appear inline.
 */
export const hydrateEmailRows = async <T extends HydratableEmailRow>(
  rows: T[],
  scopeOverride?: EmailOwnerRef,
): Promise<T[]> => {
  if (!rows.length) return [];

  const rowsByOwnerScope = new Map<string, { ownerScope: OwnerScope; indexes: number[] }>();
  rows.forEach((row, index) => {
    const ownerScope: OwnerScope = scopeOverride
      ? { ...scopeOverride, locale: row.locale }
      : ownerScopeOfRow(row);
    const key = ownerScopeKey(ownerScope);
    const group = rowsByOwnerScope.get(key);
    if (group) group.indexes.push(index);
    else rowsByOwnerScope.set(key, { ownerScope, indexes: [index] });
  });

  const hydrated: T[] = [...rows];
  await Promise.all(
    [...rowsByOwnerScope.values()].map(async ({ ownerScope, indexes }) => {
      const resolveBodies = makeCascadeHydrateBodyResolver(ownerScope);
      const groupRows = indexes.map((index) => rows[index]!);
      const rootSlugs = [...new Set(groupRows.flatMap((row) => row.componentSlugs ?? []))];
      if (rootSlugs.length) await resolveBodies(rootSlugs);

      const out = await Promise.all(
        groupRows.map(async (row) => ({
          ...row,
          mjml: await hydrateEmailComponentTags(row.mjml, resolveBodies),
        })),
      );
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
