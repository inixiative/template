/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailComponent, EmailOwnerModel } from '@template/db/generated/client/client';
import { decomposeDraftFromOwnerCascade } from '@template/email/render/decomposeDraftFromOwnerCascade';
import { ownerScopeOf } from '@template/email/render/save';
import { saveValidatedComponents } from '@template/email/render/saveComponents';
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

export const validateEmailComponentSave = async (
  input: SaveComponentInput,
  options: SaveComponentOptions = {},
): Promise<ValidatedComponentSave> => {
  const ctx = ownerScopeOf(input);
  const { mjml, refs, pendingComponents } = await decomposeDraftFromOwnerCascade(input.mjml, ctx);

  const nestedPendingComponents = pendingComponents.filter((write) => write.slug !== input.slug);
  const primaryPendingComponent = {
    ...input,
    slug: input.slug,
    locale: ctx.locale,
    mjml,
    componentSlugs: refs,
  } as EmailComponent;

  const validatedPending = await validatePendingComponents(
    [...nestedPendingComponents, primaryPendingComponent],
    nestedPendingComponents,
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
      const saved = await saveValidatedComponents(
        [...validated.nestedComponents, validated.component],
        validated.ctx,
      );
      const component = saved.find((row) => row.slug === validated.component.slug)!;
      const nestedComponents = saved.filter((row) => row.slug !== validated.component.slug);
      return { component, nestedComponents };
    },
    { timeout: 30_000 },
  );
