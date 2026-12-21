/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import type { EmailComponent } from '@template/db/generated/client/client';
import { expandComponentTagsFromOwnerCascade } from '@template/email/render/expandComponentTags';
import { expandWithPendingComponents } from '@template/email/render/expandWithPendingComponents';
import type { LensForSlug } from '@template/email/render/save';
import { validateComponentDraftAndDeriveExpectations } from '@template/email/render/saveComponents';
import type { OwnerScope, RenderObserver } from '@template/email/render/types';
import {
  type TemplateExpander,
  validateDependents,
} from '@template/email/render/validateDependents';
import type { EmailLens } from '@template/email/rules';
import { validateNoCycle } from '@template/email/validations/validateNoCycle';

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

/**
 * Shared validation pipeline for pending component writes across both template saves and direct
 * component saves: checks cycles across the batch, runs caller component-write permission checks,
 * validates each draft once (attaching derived `expectations`), and returns pending/previous
 * expanders for template composition and dependent validation.
 */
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

  const pendingBySlug = new Map(validated.map((component) => [component.slug, component]));
  const expandPending: TemplateExpander = (mjml: string, observer?: RenderObserver) =>
    expandWithPendingComponents(mjml, pendingBySlug, ctx, observer);
  const expandPrevious: TemplateExpander = (mjml: string, observer?: RenderObserver) =>
    expandComponentTagsFromOwnerCascade(mjml, ctx, observer);

  return { components: validated, expandPending, expandPrevious };
};

export const validatePendingComponentDependents = async (
  validated: ValidatedPendingComponents,
  savingTemplateSlug: string | null,
  ctx: OwnerScope,
  lensFor: LensForSlug | undefined,
): Promise<void> => {
  if (!lensFor || !validated.components.length) return;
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
