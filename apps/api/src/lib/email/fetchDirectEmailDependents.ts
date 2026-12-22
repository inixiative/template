/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { andWhere } from '@inixiative/json-rules';
import { db } from '@template/db';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { chunk, uniqBy } from 'lodash-es';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';

export type EmailDependentSummary = ModelRow<'EmailComponent' | 'EmailTemplate'> & {
  slug: string;
};

export type FetchDirectEmailDependentsOptions = {
  componentWhere?: Record<string, unknown>;
  templateWhere?: Record<string, unknown>;
};

export const fetchDirectEmailDependents = async (
  slugs: readonly string[],
  options?: FetchDirectEmailDependentsOptions,
): Promise<EmailDependentSummary[]> => {
  if (!slugs.length) return [];
  const select = { id: true, slug: true };
  const rows: EmailDependentSummary[] = [];

  for (const slugChunk of chunk(slugs, HOOK_FETCH_CHUNK_SIZE)) {
    const slugWhere =
      slugChunk.length === 1
        ? { componentSlugs: { has: slugChunk[0]! } }
        : { componentSlugs: { hasSome: slugChunk } };
    const componentWhere = options?.componentWhere
      ? andWhere([slugWhere, options.componentWhere])
      : slugWhere;
    const templateWhere = options?.templateWhere
      ? andWhere([slugWhere, options.templateWhere])
      : slugWhere;
    const [components, templates] = await Promise.all([
      db.emailComponent.findMany({ where: componentWhere, select }),
      db.emailTemplate.findMany({ where: templateWhere, select }),
    ]);
    rows.push(
      ...components.map((row) => ({ model: 'EmailComponent' as const, ...row })),
      ...templates.map((row) => ({ model: 'EmailTemplate' as const, ...row })),
    );
  }

  return uniqBy(rows, (row) => `${row.model}:${row.id}`);
};
