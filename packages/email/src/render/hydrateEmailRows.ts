/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailOwnerModel } from '@template/db/generated/client/client';
import {
  hydrateEmailComponentTags,
  makeOwnerCascadeHydrateBodyResolver,
} from '@template/email/render/hydrateEmailComponentTags';
import { type EmailOwnerRef, ownerScopeKey, ownerScopeOfRow } from '@template/email/render/owner';
import type { OwnerScope } from '@template/email/render/types';
import { LogScope, log } from '@template/shared/logger';
import { uniq } from 'es-toolkit';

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

export const hydrateEmailRows = async <T extends HydratableEmailRow>(
  rows: T[],
  readingOwner?: EmailOwnerRef,
): Promise<T[]> => {
  if (!rows.length) return [];

  const rowsByOwnerScope = new Map<string, { ownerScope: OwnerScope; indexes: number[] }>();
  rows.forEach((row, index) => {
    const ownerScope: OwnerScope = readingOwner
      ? { ...readingOwner, locale: row.locale }
      : ownerScopeOfRow(row);
    const key = ownerScopeKey(ownerScope);
    const group = rowsByOwnerScope.get(key);
    if (group) group.indexes.push(index);
    else rowsByOwnerScope.set(key, { ownerScope, indexes: [index] });
  });

  const hydrated: T[] = [...rows];
  await Promise.all(
    [...rowsByOwnerScope.values()].map(async ({ ownerScope, indexes }) => {
      const resolveBodies = makeOwnerCascadeHydrateBodyResolver(ownerScope);
      const groupRows = indexes.map((index) => rows[index]!);
      const rootSlugs = uniq(groupRows.flatMap((row) => row.componentSlugs ?? []));
      if (rootSlugs.length) await resolveBodies(rootSlugs);

      const out = await Promise.all(
        groupRows.map(async (row) => ({
          ...row,
          mjml: await hydrateEmailComponentTags(row.mjml, resolveBodies, {
            onRenderFailure: (error) => {
              log.warn(
                `Email row ${row.id} (${row.slug}, ${ownerScopeKey(ownerScope)}) hit ${error.type} on component "${error.slug}"; leaving ref unhydrated`,
                LogScope.email,
              );
            },
          }),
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
  readingOwner?: EmailOwnerRef,
): Promise<T> => (await hydrateEmailRows([row], readingOwner))[0]!;
