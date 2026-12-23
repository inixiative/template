/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses none
 */
import { EmailRenderError } from '@template/email/errors/EmailRenderError';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import type { OwnerScope } from '@template/email/render/types';

export const validateNoCycle = async (
  savingSlug: string,
  outgoingRefs: readonly string[],
  ctx: OwnerScope,
  pendingRefs?: ReadonlyMap<string, readonly string[]>,
): Promise<void> => {
  const stack: { slug: string; path: string[] }[] = outgoingRefs.map((ref) => ({
    slug: ref,
    path: [savingSlug, ref],
  }));
  const visited = new Set<string>();

  while (stack.length > 0) {
    const { slug, path } = stack.pop()!;
    if (slug === savingSlug) {
      throw new EmailRenderError(savingSlug, 'circular_ref', path);
    }
    if (visited.has(slug)) continue;
    visited.add(slug);

    const pending = pendingRefs?.get(slug);
    if (pending !== undefined) {
      for (const childRef of pending) {
        stack.push({ slug: childRef, path: [...path, childRef] });
      }
      continue;
    }

    const components = await fetchComponentsThroughOwnerCascade([slug], ctx);
    const component = components[slug];
    if (!component) continue;
    for (const childRef of component.componentSlugs) {
      stack.push({ slug: childRef, path: [...path, childRef] });
    }
  }
};
