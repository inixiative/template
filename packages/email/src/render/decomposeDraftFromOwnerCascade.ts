/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailComponent } from '@template/db/generated/client/client';
import { decomposeNodes } from '@template/email/render/decompose';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import { collectSlugsFromNodes } from '@template/email/render/nodes';
import { parseBlocks } from '@template/email/render/parseBlocks';
import type { OwnerScope } from '@template/email/render/types';
import { uniq } from 'es-toolkit';

export type DecomposedDraft = {
  mjml: string;
  refs: string[];
  pendingComponents: EmailComponent[];
};

export const decomposeDraftFromOwnerCascade = async (
  sourceMjml: string,
  ctx: OwnerScope,
): Promise<DecomposedDraft> => {
  const nodes = parseBlocks(sourceMjml);
  const existing = await fetchComponentsThroughOwnerCascade(collectSlugsFromNodes(nodes), ctx);
  const { mjml, refs, writes } = decomposeNodes(nodes, (slug) => existing[slug]?.mjml);

  const pendingComponents = writes.map((write) => ({
    slug: write.slug,
    locale: ctx.locale,
    mjml: write.mjml,
    componentSlugs: uniq(write.refs),
  })) as EmailComponent[];

  return {
    mjml,
    refs: uniq(refs),
    pendingComponents,
  };
};
