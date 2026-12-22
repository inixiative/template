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
  inheritingOwnersWhere,
  isAncestorOrSameEmailOwner,
  ownerCascadeWhere,
} from '@template/email/render';
import { compact, groupBy, uniq } from 'lodash-es';
import type { RuleReferenceSurfaceSource } from '#/hooks/ruleReference/fetchReferencingSources';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { fetchDirectEmailDependents } from '#/lib/email/fetchDirectEmailDependents';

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

const ownerScopeKey = (locale: string, owner: EmailOwnerRef): string =>
  separatedKey(
    locale,
    owner.ownerModel,
    owner.organizationId ?? '',
    owner.spaceId ?? '',
    owner.userId ?? '',
  );

const narrowedOwnerFor = (
  current: EmailOwnerRef,
  dependent: EmailOwnerRef,
): EmailOwnerRef | null => {
  if (isAncestorOrSameEmailOwner(current, dependent)) return emailOwnerRefOf(dependent);
  if (isAncestorOrSameEmailOwner(dependent, current)) return current;
  return null;
};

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
      inheritingOwnersWhere('EmailComponent', owner),
    ]),
  );
  return andWhere([{ locale, componentSlugs: { hasSome: slugs } }, ownerFilter]);
};

const inheritingWhereForGroup = (
  model: 'EmailComponent' | 'EmailTemplate',
  entries: readonly ScopedComponentSlug[],
): Record<string, unknown> | null => {
  const first = entries[0];
  if (!first) return null;
  const { locale, owner } = first;
  const inheriting = inheritingOwnersWhere(model, owner);
  if (!inheriting) return null;
  const slugs = uniq(entries.map((entry) => entry.slug));
  return andWhere([{ locale, componentSlugs: { hasSome: slugs } }, inheriting]);
};

const fetchEmbeddingSlugClosure = async (
  seeds: readonly ScopedComponentSlug[],
): Promise<ScopedComponentSlug[]> => {
  const seen = new Set<string>();
  const discovered: ScopedComponentSlug[] = [];
  let frontier: ScopedComponentSlug[] = [];

  const addScopedSlug = (entry: ScopedComponentSlug): boolean => {
    const key = separatedKey(ownerScopeKey(entry.locale, entry.owner), entry.slug);
    if (seen.has(key)) return false;
    seen.add(key);
    discovered.push(entry);
    return true;
  };

  for (const seed of seeds) {
    if (addScopedSlug(seed)) frontier.push(seed);
  }

  while (frontier.length) {
    const groups = Object.values(
      groupBy(frontier, (entry) => ownerScopeKey(entry.locale, entry.owner)),
    );
    const matching = (await db.emailComponent.findMany({
      where: orWhere(compact(groups.map(lineageWhereForGroup))),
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
    })) as EmailComponentLineageRow[];

    const nextFrontier: ScopedComponentSlug[] = [];
    for (const row of matching) {
      for (const entry of frontier) {
        if (entry.locale !== row.locale || !row.componentSlugs.includes(entry.slug)) continue;
        const narrowed = narrowedOwnerFor(entry.owner, row);
        if (!narrowed) continue;
        const candidate = { slug: row.slug, locale: row.locale, owner: narrowed };
        if (addScopedSlug(candidate)) nextFrontier.push(candidate);
      }
    }
    frontier = nextFrontier;
  }

  return discovered;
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

  const discovered = await fetchEmbeddingSlugClosure(
    components.map((component) => ({
      slug: component.slug,
      locale: component.locale,
      owner: emailOwnerRefOf(component),
    })),
  );
  const groups = Object.values(
    groupBy(discovered, (entry) => ownerScopeKey(entry.locale, entry.owner)),
  );
  const componentClauses = compact(
    groups.map((entries) => inheritingWhereForGroup('EmailComponent', entries)),
  );
  const templateClauses = compact(
    groups.map((entries) => inheritingWhereForGroup('EmailTemplate', entries)),
  );
  if (!componentClauses.length && !templateClauses.length) return [];

  const dependents = await fetchDirectEmailDependents(uniq(discovered.map((entry) => entry.slug)), {
    componentWhere: componentClauses.length ? orWhere(componentClauses) : { id: { in: [] } },
    templateWhere: templateClauses.length ? orWhere(templateClauses) : { id: { in: [] } },
  });
  return dependents.map(({ model, id }) => ({ model, id }));
};
