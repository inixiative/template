/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import { uniq } from 'es-toolkit';

export const fetchEmbeddingComponentSlugs = async (
  seedSlugs: readonly string[],
  componentScopeWhere: Record<string, unknown>,
): Promise<string[]> => {
  const seen = new Set<string>();
  let frontier = uniq(seedSlugs);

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
