/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailComponent } from '@template/db/generated/client/client';
import { fetchStoredLensAndBuildEmailLens } from '@template/email/registry/emailLensFor';
import { makePendingComponentExpanders } from '@template/email/render/expandComponentTagsWithPending';
import type { LensForSlug } from '@template/email/render/save';
import { validateComponentDraftAndDeriveExpectations } from '@template/email/render/saveComponents';
import type { OwnerScope } from '@template/email/render/types';
import {
  type TemplateExpander,
  validateDependents,
} from '@template/email/render/validateDependents';
import type { EmailLens } from '@template/email/rules';
import { validateNoCycle } from '@template/email/validations/validateNoCycle';
import { indexBy } from '@template/shared/utils/indexBy';

export type SaveEmailOptions = {
  lens?: EmailLens;
  lensFor?: LensForSlug;
  assertCanWriteComponents?: (
    components: readonly Pick<EmailComponent, 'slug' | 'locale'>[],
  ) => Promise<void>;
};

export type ValidatedPendingComponents = {
  components: EmailComponent[];
  expandPending: TemplateExpander;
  expandPrevious: TemplateExpander;
};

export const validatePendingComponents = async (
  pendingComponents: EmailComponent[],
  componentsRequiringPermissionCheck: readonly Pick<EmailComponent, 'slug' | 'locale'>[],
  ctx: OwnerScope,
  options: SaveEmailOptions,
): Promise<ValidatedPendingComponents> => {
  const pendingRefs = new Map(
    pendingComponents.map((component) => [component.slug, component.componentSlugs ?? []]),
  );
  for (const component of pendingComponents) {
    await validateNoCycle(component.slug, component.componentSlugs ?? [], ctx, pendingRefs);
  }

  if (componentsRequiringPermissionCheck.length) {
    await options.assertCanWriteComponents?.(componentsRequiringPermissionCheck);
  }

  const validated: EmailComponent[] = [];
  for (const component of pendingComponents) {
    const expectations = await validateComponentDraftAndDeriveExpectations(component, options.lens);
    validated.push({ ...component, expectations });
  }

  const pendingBySlug = indexBy(validated, (component) => component.slug);
  const { expandPending, expandPrevious } = makePendingComponentExpanders(pendingBySlug, ctx);

  return { components: validated, expandPending, expandPrevious };
};

export const validatePendingComponentDependents = async (
  validated: ValidatedPendingComponents,
  savingTemplateSlug: string | null,
  ctx: OwnerScope,
  lensFor: LensForSlug = fetchStoredLensAndBuildEmailLens,
): Promise<void> => {
  if (!validated.components.length) return;
  await validateDependents(
    validated.components.map((component) => component.slug),
    savingTemplateSlug,
    ctx,
    lensFor,
    {
      expandPending: validated.expandPending,
      expandPrevious: validated.expandPrevious,
    },
  );
};
