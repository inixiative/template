/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import {
  expandComponentTagsFromOwnerCascade,
  expandComponentTagsWithFetcher,
  type FetchComponents,
} from '@template/email/render/expandComponentTags';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import type { OwnerScope, RenderObserver } from '@template/email/render/types';
import type {
  TemplateExpander,
  ValidateDependentsExpanders,
} from '@template/email/render/validateDependents';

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

export const expandComponentTagsWithPending = (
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

export const makePendingComponentExpanders = (
  pendingComponents: ReadonlyMap<string, { mjml: string }>,
  ctx: OwnerScope,
): ValidateDependentsExpanders => {
  const expandPending: TemplateExpander = (mjml, observer) =>
    expandComponentTagsWithPending(mjml, pendingComponents, ctx, observer);
  const expandPrevious: TemplateExpander = (mjml, observer) =>
    expandComponentTagsFromOwnerCascade(mjml, ctx, observer);
  return { expandPending, expandPrevious };
};
