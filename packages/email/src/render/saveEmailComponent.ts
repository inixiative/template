/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailComponent, EmailOwnerModel } from '@template/db/generated/client/client';
import { decomposeNodes } from '@template/email/render/decompose';
import { expandComponentTagsFromOwnerCascade } from '@template/email/render/expandComponentTags';
import { expandWithComponentOverlay } from '@template/email/render/expandWithComponentOverlay';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import { collectSlugsFromNodes } from '@template/email/render/nodes';
import { parseBlocks } from '@template/email/render/parseBlocks';
import { type LensForSlug, ownerScopeOf } from '@template/email/render/save';
import { saveComponents, validateComponentDraft } from '@template/email/render/saveComponents';
import type { OwnerScope } from '@template/email/render/types';
import { validateDependents } from '@template/email/render/validateDependents';
import type { EmailLens } from '@template/email/rules';
import { validateNoCycle } from '@template/email/validations/validateNoCycle';

export type SaveComponentInput = Partial<EmailComponent> & {
  mjml: string;
  slug: string;
  ownerModel: EmailOwnerModel;
  organizationId?: string | null;
  spaceId?: string | null;
  userId?: string | null;
  locale?: string;
};

export type SaveComponentOptions = {
  lens?: EmailLens;
  lensFor?: LensForSlug;
  assertCanWriteComponents?: (
    components: readonly Pick<EmailComponent, 'slug' | 'locale'>[],
  ) => Promise<void>;
};

export type ValidatedComponentSave = {
  component: EmailComponent;
  nestedComponents: EmailComponent[];
  ctx: OwnerScope;
};

export type SaveComponentResult = {
  component: EmailComponent;
  nestedComponents: EmailComponent[];
};

/**
 * Validates a direct `EmailComponent` write — including any nested `{{#component:slug}}...` blocks
 * carried inside its MJML — without writing to Postgres. Checks cycles across the entire pending
 * batch, component permissions on nested writes, MJML fragment validity, and every effective
 * template (owned or inherited) in the editing owner's scope.
 */
export const validateEmailComponentSave = async (
  input: SaveComponentInput,
  options: SaveComponentOptions = {},
): Promise<ValidatedComponentSave> => {
  const ctx = ownerScopeOf(input);
  const nodes = parseBlocks(input.mjml);
  const referencedSlugs = collectSlugsFromNodes(nodes);

  const existing = referencedSlugs.length
    ? await fetchComponentsThroughOwnerCascade(referencedSlugs, ctx)
    : {};
  const { mjml, refs, writes } = decomposeNodes(nodes, (slug) => existing[slug]?.mjml);

  const nestedComponents = writes
    .filter((write) => write.slug !== input.slug)
    .map((write) => ({
      slug: write.slug,
      locale: ctx.locale,
      mjml: write.mjml,
      componentSlugs: [...new Set(write.refs)],
    })) as EmailComponent[];

  const primaryComponent = {
    ...input,
    slug: input.slug,
    locale: ctx.locale,
    mjml,
    componentSlugs: [...new Set(refs)],
  } as EmailComponent;

  const allComponents = [...nestedComponents, primaryComponent];
  const pendingRefs = new Map(
    allComponents.map((component) => [component.slug, component.componentSlugs ?? []]),
  );
  for (const component of allComponents) {
    await validateNoCycle(component.slug, component.componentSlugs ?? [], ctx, pendingRefs);
  }

  if (nestedComponents.length) {
    await options.assertCanWriteComponents?.(nestedComponents);
  }

  for (const component of allComponents) {
    await validateComponentDraft(component, options.lens);
  }

  if (options.lensFor) {
    const overlay = new Map(allComponents.map((component) => [component.slug, component]));
    const expandOverlay = (sourceMjml: string) =>
      expandWithComponentOverlay(sourceMjml, overlay, ctx);
    const expandBefore = (sourceMjml: string) =>
      expandComponentTagsFromOwnerCascade(sourceMjml, ctx);

    for (const component of allComponents) {
      await validateDependents(
        component.slug,
        null,
        ctx,
        options.lensFor,
        expandOverlay,
        expandBefore,
      );
    }
  }

  return { component: primaryComponent, nestedComponents, ctx };
};

export const saveEmailComponent = async (
  input: SaveComponentInput,
  options: SaveComponentOptions = {},
): Promise<SaveComponentResult> =>
  db.txn(
    async () => {
      const validated = await validateEmailComponentSave(input, options);
      const saved = await saveComponents(
        [...validated.nestedComponents, validated.component],
        validated.ctx,
        options.lens,
      );
      const component = saved.find((row) => row.slug === validated.component.slug);
      if (!component)
        throw new Error(`saveComponents did not return "${validated.component.slug}"`);
      const nestedComponents = saved.filter((row) => row.slug !== validated.component.slug);
      return { component, nestedComponents };
    },
    { timeout: 30_000 },
  );
