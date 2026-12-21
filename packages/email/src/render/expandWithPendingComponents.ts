/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  expandComponentTagsWithFetcher,
  type FetchComponents,
} from '@template/email/render/expandComponentTags';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import type { OwnerScope, RenderObserver } from '@template/email/render/types';

const makePendingComponentFetcher = (
  pendingComponents: ReadonlyMap<string, { mjml: string }>,
  ctx: OwnerScope,
): FetchComponents => {
  return async (slugs) => {
    const out: Record<string, { mjml: string } | undefined> = Object.create(null);
    const missing: string[] = [];
    for (const slug of slugs) {
      const pending = pendingComponents.get(slug);
      if (pending !== undefined) out[slug] = pending;
      else missing.push(slug);
    }
    if (missing.length) {
      const fetched = await fetchComponentsThroughOwnerCascade(missing, ctx);
      for (const slug of missing) out[slug] = fetched[slug];
    }
    return out;
  };
};

export const expandWithPendingComponents = (
  mjml: string,
  pendingComponents: ReadonlyMap<string, { mjml: string }>,
  ctx: OwnerScope,
  observer?: RenderObserver,
): Promise<string> =>
  expandComponentTagsWithFetcher(
    mjml,
    makePendingComponentFetcher(pendingComponents, ctx),
    observer,
  );
