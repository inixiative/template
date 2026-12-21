/**
 * @atlas
 * @kind service
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type {
  EmailComponent,
  EmailOwnerModel,
  EmailTemplate,
} from '@template/db/generated/client/client';
import { TokenValidationError } from '@template/email/errors/TokenValidationError';
import { decomposeNodes } from '@template/email/render/decompose';
import { expandComponentTagsFromOwnerCascade } from '@template/email/render/expandComponentTags';
import { expandWithComponentOverlay } from '@template/email/render/expandWithComponentOverlay';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import { collectSlugsFromNodes } from '@template/email/render/nodes';
import { parseBlocks } from '@template/email/render/parseBlocks';
import { saveComponents, validateComponentDraft } from '@template/email/render/saveComponents';
import type { OwnerScope } from '@template/email/render/types';
import { upsertEmailTemplateRowAtOwnerScope } from '@template/email/render/upsertEmailTemplateRowAtOwnerScope';
import { validateDependents } from '@template/email/render/validateDependents';
import { withoutConditionals } from '@template/email/render/withoutConditionals';
import type { EmailLens } from '@template/email/rules';
import { assertNoOverrideIsPinnedToChangingKind } from '@template/email/validations/assertNoOverrideIsPinnedToChangingKind';
import { resolveEmailTemplateKindAtOwnerOrThrow } from '@template/email/validations/resolveEmailTemplateKindAtOwnerOrThrow';
import { assertValidConditions } from '@template/email/validations/validateConditions';
import { validateMjml } from '@template/email/validations/validateMjml';
import { validateNoCycle } from '@template/email/validations/validateNoCycle';
import { assertValidTokens } from '@template/email/validations/validateTokens';

export type SaveTemplateInput = Partial<EmailTemplate> & {
  mjml: string;
  slug: string;
  ownerModel: EmailOwnerModel;
  organizationId?: string | null;
  spaceId?: string | null;
  userId?: string | null;
  locale?: string;
};

export type SaveTemplateResult = {
  template: EmailTemplate;
  components: EmailComponent[];
};

export type ValidatedTemplateSave = {
  template: EmailTemplate;
  components: EmailComponent[];
  composed: string;
  ctx: OwnerScope;
};

export type LensForSlug = (slug: string, owner: OwnerScope) => Promise<EmailLens | undefined>;

export type SaveTemplateOptions = {
  lens?: EmailLens;
  lensFor?: LensForSlug;
  assertCanWriteComponents?: (
    components: readonly Pick<EmailComponent, 'slug' | 'locale'>[],
  ) => Promise<void>;
};

export const ownerScopeOf = (
  input: Pick<SaveTemplateInput, 'ownerModel' | 'organizationId' | 'spaceId' | 'userId' | 'locale'>,
): OwnerScope => ({
  ownerModel: input.ownerModel,
  organizationId: input.organizationId,
  spaceId: input.spaceId,
  userId: input.userId,
  locale: input.locale ?? 'en',
});

/**
 * Runs every validation and normalization step of `saveEmailTemplate` without writing to Postgres.
 * Used directly by `saveEmailTemplate` (inside its transaction) and available for dry-run callers.
 */
export const validateEmailTemplateSave = async (
  input: SaveTemplateInput,
  options: SaveTemplateOptions = {},
): Promise<ValidatedTemplateSave> => {
  await validateMjml(input.mjml);
  const nodes = parseBlocks(input.mjml);
  assertValidConditions(input.mjml, { lens: options.lens });
  if (input.subject) assertValidConditions(input.subject, { isSubject: true, lens: options.lens });

  const ctx = ownerScopeOf(input);
  const slugs = collectSlugsFromNodes(nodes);

  const existing = await fetchComponentsThroughOwnerCascade(slugs, ctx);
  const { mjml, refs, writes } = decomposeNodes(nodes, (slug) => existing[slug]?.mjml);

  const finalComponents = writes.map((write) => ({
    slug: write.slug,
    locale: ctx.locale,
    mjml: write.mjml,
    componentSlugs: [...new Set(write.refs)],
  })) as EmailComponent[];

  const kind = await resolveEmailTemplateKindAtOwnerOrThrow(ctx, {
    slug: input.slug,
    locale: ctx.locale,
    kind: input.kind,
  });

  const finalTemplate = {
    ...input,
    kind,
    mjml,
    componentSlugs: [...new Set(refs)],
    locale: ctx.locale,
  } as EmailTemplate;

  const pendingRefs = new Map(
    finalComponents.map((component) => [component.slug, component.componentSlugs ?? []]),
  );
  for (const component of finalComponents) {
    await validateNoCycle(component.slug, component.componentSlugs ?? [], ctx, pendingRefs);
  }

  if (finalComponents.length) {
    await options.assertCanWriteComponents?.(finalComponents);
    for (const component of finalComponents) {
      await validateComponentDraft(component, options.lens);
    }
  }

  await assertNoOverrideIsPinnedToChangingKind({
    slug: finalTemplate.slug,
    locale: finalTemplate.locale,
    kind: finalTemplate.kind,
    ownerModel: ctx.ownerModel,
    organizationId: ctx.organizationId ?? null,
    spaceId: ctx.spaceId ?? null,
    userId: ctx.userId ?? null,
    inheritToSpaces: finalTemplate.inheritToSpaces,
  });

  const overlay = new Map(finalComponents.map((component) => [component.slug, component]));
  const expandOverlay = (sourceMjml: string) =>
    expandWithComponentOverlay(sourceMjml, overlay, ctx);
  const expandBefore = (sourceMjml: string) => expandComponentTagsFromOwnerCascade(sourceMjml, ctx);

  const composed = await expandOverlay(finalTemplate.mjml);
  assertValidConditions(composed, { lens: options.lens });
  assertValidTokens(composed, { lens: options.lens });
  if (finalTemplate.subject)
    assertValidTokens(finalTemplate.subject, { lens: options.lens, isSubject: true });

  if (finalTemplate.kind && finalTemplate.kind !== 'system') {
    if (!withoutConditionals(composed).includes('{{system.unsubscribeUrl}}')) {
      throw new TokenValidationError([
        {
          path: 'system.unsubscribeUrl',
          message: `Non-system email template "${finalTemplate.slug}" must include an unconditional unsubscribe link {{system.unsubscribeUrl}}.`,
        },
      ]);
    }
  }

  if (options.lensFor) {
    for (const component of finalComponents) {
      await validateDependents(
        component.slug,
        finalTemplate.slug,
        ctx,
        options.lensFor,
        expandOverlay,
        expandBefore,
      );
    }
  }

  return { template: finalTemplate, components: finalComponents, composed, ctx };
};

export const saveEmailTemplate = async (
  input: SaveTemplateInput,
  options: SaveTemplateOptions = {},
): Promise<SaveTemplateResult> =>
  db.txn(
    async () => {
      const validated = await validateEmailTemplateSave(input, options);
      const components = validated.components.length
        ? await saveComponents(validated.components, validated.ctx, options.lens)
        : [];
      const template = await upsertEmailTemplateRowAtOwnerScope(validated.template, validated.ctx);
      return { template, components };
    },
    { timeout: 30_000 },
  );
