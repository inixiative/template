/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses none
 */
import { EmailRenderError } from '@template/email/errors/EmailRenderError';
import { serializeNodesToMjml } from '@template/email/render/decompose';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import type { ComponentNode, Node, SlotNode } from '@template/email/render/nodes';
import { parseBlocks } from '@template/email/render/parseBlocks';
import type { OwnerScope, RenderObserver } from '@template/email/render/types';
import { uniqMap } from '@template/shared/utils/uniqMap';

export type ResolveHydrateBodies = (slugs: string[]) => Promise<Record<string, string | undefined>>;

export const makeOwnerCascadeHydrateBodyResolver = (ctx: OwnerScope): ResolveHydrateBodies => {
  const bodiesBySlug = new Map<string, string | undefined>();
  return async (slugs) => {
    const missing = slugs.filter((slug) => !bodiesBySlug.has(slug));
    if (missing.length) {
      const fetched = await fetchComponentsThroughOwnerCascade(missing, ctx);
      for (const slug of missing) bodiesBySlug.set(slug, fetched[slug]?.mjml);
    }
    const out: Record<string, string | undefined> = Object.create(null);
    for (const slug of slugs) out[slug] = bodiesBySlug.get(slug);
    return out;
  };
};

export const hydrateEmailComponentTags = async (
  mjml: string,
  resolve: ResolveHydrateBodies,
  observer?: RenderObserver,
): Promise<string> =>
  serializeNodesToMjml(await hydrateNodes(parseBlocks(mjml), resolve, [], observer));

export const hydrateEmailComponentTagsFromOwnerCascade = (
  mjml: string,
  ctx: OwnerScope,
  observer?: RenderObserver,
): Promise<string> =>
  hydrateEmailComponentTags(mjml, makeOwnerCascadeHydrateBodyResolver(ctx), observer);

const hydrateNodes = async (
  nodes: Node[],
  resolve: ResolveHydrateBodies,
  path: string[],
  observer?: RenderObserver,
): Promise<Node[]> => {
  const slugs = uniqMap(
    nodes.filter((node): node is ComponentNode => node.type === 'component'),
    (node) => node.slug,
  );
  const bodies = slugs.length ? await resolve(slugs) : {};

  const out: Node[] = [];
  for (const node of nodes) {
    if (node.type === 'text') {
      out.push(node);
      continue;
    }
    if (node.type === 'slot') {
      out.push({ ...node, children: await hydrateNodes(node.children, resolve, path, observer) });
      continue;
    }
    out.push(await hydrateComponentRef(node, bodies[node.slug], resolve, path, observer));
  }
  return out;
};

const hydrateComponentRef = async (
  node: ComponentNode,
  body: string | undefined,
  resolve: ResolveHydrateBodies,
  path: string[],
  observer?: RenderObserver,
): Promise<ComponentNode> => {
  const overrideNodes = node.children.filter(
    (child): child is SlotNode => child.type === 'slot' && !child.isDefault,
  );
  const overrides = await hydrateNodes(overrideNodes, resolve, path, observer);

  if (body === undefined) return { ...node, children: overrides };

  if (path.includes(node.slug)) {
    const error = new EmailRenderError(node.slug, 'circular_ref', [...path, node.slug]);
    if (observer?.onRenderFailure) {
      observer.onRenderFailure(error);
      return { ...node, children: overrides };
    }
    throw error;
  }

  const hydratedBody = markOwnBodySlotsDefault(
    await hydrateNodes(parseBlocks(body), resolve, [...path, node.slug], observer),
  );
  return { ...node, children: [...hydratedBody, ...overrides] };
};

const markOwnBodySlotsDefault = (nodes: Node[]): Node[] =>
  nodes.map((node) =>
    node.type === 'slot'
      ? { ...node, isDefault: true, children: markOwnBodySlotsDefault(node.children) }
      : node,
  );
