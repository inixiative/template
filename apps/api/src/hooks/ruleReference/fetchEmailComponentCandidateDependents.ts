/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { separatedKey } from '@inixiative/field-map';
import { andWhere, orWhere } from '@inixiative/json-rules';
import { db } from '@template/db';
import type { EmailComponent } from '@template/db/generated/client/client';
import {
  type EmailOwnerRef,
  emailOwnerRefOf,
  isAncestorOrSameEmailOwner,
  ownerCascadeWhere,
  ownerInverseCascadeWhere,
  ownerScopeKey,
} from '@template/email/render';
import { chunk, compact, groupBy, uniq } from 'lodash-es';
import type { RuleReferenceSurfaceSource } from '#/hooks/ruleReference/fetchReferencingSources';
import { fetchRowsById } from '#/hooks/shared/hookRows';

const OWNER_GROUP_CHUNK_SIZE = 100;

type EmailComponentScopeRow = Pick<
  EmailComponent,
  'id' | 'slug' | 'locale' | 'ownerModel' | 'organizationId' | 'spaceId' | 'userId'
>;

type EmailComponentLineageRow = EmailComponentScopeRow & { componentSlugs: string[] };

type ScopedComponentSlug = {
  slug: string;
  locale: string;
  owner: EmailOwnerRef;
};

const scopeKeyOf = (entry: Pick<ScopedComponentSlug, 'locale' | 'owner'>): string =>
  ownerScopeKey({ ...entry.owner, locale: entry.locale });

const lineageWhereForGroup = (
  entries: readonly ScopedComponentSlug[],
): Record<string, unknown> | null => {
  const first = entries[0];
  if (!first) return null;
  const { locale, owner } = first;
  const slugs = uniq(entries.map((entry) => entry.slug));
  const ownerFilter = orWhere(
    compact([
      ownerCascadeWhere('EmailComponent', owner),
      ownerInverseCascadeWhere('EmailComponent', owner, { includeOwnTier: true }),
    ]),
  );
  return andWhere([{ locale, componentSlugs: { hasSome: slugs } }, ownerFilter]);
};

const inheritingTemplateWhereForGroup = (
  entries: readonly ScopedComponentSlug[],
): Record<string, unknown> | null => {
  const first = entries[0];
  if (!first) return null;
  const { locale, owner } = first;
  const inheriting = ownerInverseCascadeWhere('EmailTemplate', owner, { includeOwnTier: true });
  if (!inheriting) return null;
  const slugs = uniq(entries.map((entry) => entry.slug));
  return andWhere([{ locale, componentSlugs: { hasSome: slugs } }, inheriting]);
};

const fetchEmbeddingSlugClosure = async (
  seeds: readonly ScopedComponentSlug[],
): Promise<{ discovered: ScopedComponentSlug[]; inheritingComponentIds: Set<string> }> => {
  const seen = new Set<string>();
  const discovered: ScopedComponentSlug[] = [];
  const inheritingComponentIds = new Set<string>();
  let frontier: ScopedComponentSlug[] = [];

  const addScopedSlug = (entry: ScopedComponentSlug): boolean => {
    const key = separatedKey(scopeKeyOf(entry), entry.slug);
    if (seen.has(key)) return false;
    seen.add(key);
    discovered.push(entry);
    return true;
  };

  for (const seed of seeds) {
    if (addScopedSlug(seed)) frontier.push(seed);
  }

  while (frontier.length) {
    const groups = Object.values(groupBy(frontier, scopeKeyOf));
    const matching: EmailComponentLineageRow[] = [];
    for (const groupChunk of chunk(groups, OWNER_GROUP_CHUNK_SIZE)) {
      const clauses = compact(groupChunk.map(lineageWhereForGroup));
      if (!clauses.length) continue;
      matching.push(
        ...((await db.emailComponent.findMany({
          where: orWhere(clauses),
          select: {
            id: true,
            slug: true,
            locale: true,
            ownerModel: true,
            organizationId: true,
            spaceId: true,
            userId: true,
            componentSlugs: true,
          },
        })) as EmailComponentLineageRow[]),
      );
    }

    const nextFrontier: ScopedComponentSlug[] = [];
    for (const row of matching) {
      for (const entry of frontier) {
        if (entry.locale !== row.locale || !row.componentSlugs.includes(entry.slug)) continue;
        let narrowed: EmailOwnerRef | null = null;
        if (isAncestorOrSameEmailOwner(entry.owner, row)) {
          inheritingComponentIds.add(row.id);
          narrowed = emailOwnerRefOf(row);
        } else if (isAncestorOrSameEmailOwner(row, entry.owner)) {
          narrowed = entry.owner;
        }
        if (!narrowed) continue;
        const candidate = { slug: row.slug, locale: row.locale, owner: narrowed };
        if (addScopedSlug(candidate)) nextFrontier.push(candidate);
      }
    }
    frontier = nextFrontier;
  }

  return { discovered, inheritingComponentIds };
};

export const fetchEmailComponentCandidateDependents = async (
  componentIds: readonly string[],
): Promise<RuleReferenceSurfaceSource[]> => {
  const components = Object.values(
    await fetchRowsById<EmailComponentScopeRow>('EmailComponent', componentIds, {
      id: true,
      slug: true,
      locale: true,
      ownerModel: true,
      organizationId: true,
      spaceId: true,
      userId: true,
    }),
  );
  if (!components.length) return [];

  const { discovered, inheritingComponentIds } = await fetchEmbeddingSlugClosure(
    components.map((component) => ({
      slug: component.slug,
      locale: component.locale,
      owner: emailOwnerRefOf(component),
    })),
  );

  const templateIds = new Set<string>();
  const groups = Object.values(groupBy(discovered, scopeKeyOf));
  for (const groupChunk of chunk(groups, OWNER_GROUP_CHUNK_SIZE)) {
    const clauses = compact(groupChunk.map(inheritingTemplateWhereForGroup));
    if (!clauses.length) continue;
    const templates = await db.emailTemplate.findMany({
      where: orWhere(clauses),
      select: { id: true },
    });
    for (const template of templates) templateIds.add(template.id);
  }

  return [
    ...[...inheritingComponentIds].map((id) => ({ model: 'EmailComponent' as const, id })),
    ...[...templateIds].map((id) => ({ model: 'EmailTemplate' as const, id })),
  ];
};
