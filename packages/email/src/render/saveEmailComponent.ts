/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailComponent, EmailOwnerModel } from '@template/db/generated/client/client';
import { decomposeNodes } from '@template/email/render/decompose';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import { collectSlugsFromNodes } from '@template/email/render/nodes';
import { parseBlocks } from '@template/email/render/parseBlocks';
import { ownerScopeOf } from '@template/email/render/save';
import { persistValidatedComponents } from '@template/email/render/saveComponents';
import type { OwnerScope } from '@template/email/render/types';
import {
  type SaveEmailOptions,
  validatePendingComponentDependents,
  validatePendingComponents,
} from '@template/email/render/validatePendingComponents';

export type SaveComponentInput = Partial<EmailComponent> & {
  mjml: string;
  slug: string;
  ownerModel: EmailOwnerModel;
  organizationId?: string | null;
  spaceId?: string | null;
  userId?: string | null;
  locale?: string;
};

export type SaveComponentOptions = SaveEmailOptions;

export type SaveComponentResult = {
  component: EmailComponent;
  nestedComponents: EmailComponent[];
};

export type ValidatedComponentSave = SaveComponentResult & {
  ctx: OwnerScope;
};

/**
 * Validates a direct `EmailComponent` write — including nested `{{#component:slug}}...` blocks —
 * without writing to Postgres.
 */
export const validateEmailComponentSave = async (
  input: SaveComponentInput,
  options: SaveComponentOptions = {},
): Promise<ValidatedComponentSave> => {
  const ctx = ownerScopeOf(input);
  const nodes = parseBlocks(input.mjml);
  const existing = await fetchComponentsThroughOwnerCascade(collectSlugsFromNodes(nodes), ctx);
  const { mjml, refs, writes } = decomposeNodes(nodes, (slug) => existing[slug]?.mjml);

  const nestedDrafts = writes
    .filter((write) => write.slug !== input.slug)
    .map((write) => ({
      slug: write.slug,
      locale: ctx.locale,
      mjml: write.mjml,
      componentSlugs: [...new Set(write.refs)],
    })) as EmailComponent[];

  const primaryDraft = {
    ...input,
    slug: input.slug,
    locale: ctx.locale,
    mjml,
    componentSlugs: [...new Set(refs)],
  } as EmailComponent;

  const validatedPending = await validatePendingComponents(
    [...nestedDrafts, primaryDraft],
    nestedDrafts,
    ctx,
    options,
  );
  await validatePendingComponentDependents(validatedPending, null, ctx, options.lensFor);

  const component = validatedPending.components.find((row) => row.slug === input.slug)!;
  const nestedComponents = validatedPending.components.filter((row) => row.slug !== input.slug);
  return { component, nestedComponents, ctx };
};

export const saveEmailComponent = async (
  input: SaveComponentInput,
  options: SaveComponentOptions = {},
): Promise<SaveComponentResult> =>
  db.txn(
    async () => {
      const validated = await validateEmailComponentSave(input, options);
      const saved = await persistValidatedComponents(
        [...validated.nestedComponents, validated.component],
        validated.ctx,
      );
      const component = saved.find((row) => row.slug === validated.component.slug)!;
      const nestedComponents = saved.filter((row) => row.slug !== validated.component.slug);
      return { component, nestedComponents };
    },
    { timeout: 30_000 },
  );
