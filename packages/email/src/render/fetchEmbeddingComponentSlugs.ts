/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';

/**
 * Transitively walks `EmailComponent.componentSlugs` upward within `componentScopeWhere`,
 * returning `seedSlugs` plus every component slug that embeds them directly or indirectly.
 */
export const fetchEmbeddingComponentSlugs = async (
  seedSlugs: readonly string[],
  componentScopeWhere: Record<string, unknown>,
): Promise<string[]> => {
  const seen = new Set<string>();
  let frontier = [...new Set(seedSlugs)];

  while (frontier.length) {
    const batch = frontier.filter((slug) => !seen.has(slug));
    if (!batch.length) break;
    for (const slug of batch) seen.add(slug);

    const referencing = await db.withoutDeleted(() =>
      db.emailComponent.findMany({
        where: { ...componentScopeWhere, componentSlugs: { hasSome: batch } },
      }),
    );
    frontier = referencing.map((component) => component.slug).filter((slug) => !seen.has(slug));
  }

  return [...seen];
};
