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
import { decomposeDraftFromOwnerCascade } from '@template/email/render/decomposeDraftFromOwnerCascade';
import { saveValidatedComponents } from '@template/email/render/saveComponents';
import type { OwnerScope } from '@template/email/render/types';
import { unconditionalUnsubscribeIssue } from '@template/email/render/unconditionalUnsubscribe';
import { upsertEmailTemplateRowAtOwnerScope } from '@template/email/render/upsertEmailTemplateRowAtOwnerScope';
import {
  type SaveEmailOptions,
  validatePendingComponentDependents,
  validatePendingComponents,
} from '@template/email/render/validatePendingComponents';
import type { EmailLens } from '@template/email/rules';
import { assertNoOverrideIsPinnedToChangingKind } from '@template/email/validations/assertNoOverrideIsPinnedToChangingKind';
import { resolveEmailTemplateKindAtOwnerOrThrow } from '@template/email/validations/resolveEmailTemplateKindAtOwnerOrThrow';
import { assertValidConditions } from '@template/email/validations/validateConditions';
import { validateMjml } from '@template/email/validations/validateMjml';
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

export type SaveTemplateOptions = SaveEmailOptions;

export const ownerScopeOf = (
  input: Pick<SaveTemplateInput, 'ownerModel' | 'organizationId' | 'spaceId' | 'userId' | 'locale'>,
): OwnerScope => ({
  ownerModel: input.ownerModel,
  organizationId: input.organizationId,
  spaceId: input.spaceId,
  userId: input.userId,
  locale: input.locale ?? 'en',
});

export const validateEmailTemplateSave = async (
  input: SaveTemplateInput,
  options: SaveTemplateOptions = {},
): Promise<ValidatedTemplateSave> => {
  await validateMjml(input.mjml);
  assertValidConditions(input.mjml, { lens: options.lens });
  if (input.subject) assertValidConditions(input.subject, { isSubject: true, lens: options.lens });

  const ctx = ownerScopeOf(input);
  const { mjml, refs, pendingComponents } = await decomposeDraftFromOwnerCascade(input.mjml, ctx);

  const kind = await resolveEmailTemplateKindAtOwnerOrThrow(ctx, {
    slug: input.slug,
    locale: ctx.locale,
    kind: input.kind,
  });

  const finalTemplate = {
    ...input,
    kind,
    mjml,
    componentSlugs: refs,
    locale: ctx.locale,
  } as EmailTemplate;

  const validatedPending = await validatePendingComponents(
    pendingComponents,
    pendingComponents,
    ctx,
    options,
  );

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

  const composed = await validatedPending.expandPending(finalTemplate.mjml);
  assertValidConditions(composed, { lens: options.lens });
  assertValidTokens(composed, { lens: options.lens });
  if (finalTemplate.subject)
    assertValidTokens(finalTemplate.subject, { lens: options.lens, isSubject: true });

  const unsubscribeIssue = unconditionalUnsubscribeIssue(finalTemplate, composed);
  if (unsubscribeIssue) throw new TokenValidationError([unsubscribeIssue]);

  await validatePendingComponentDependents(
    validatedPending,
    finalTemplate.slug,
    ctx,
    options.lensFor,
  );

  return { template: finalTemplate, components: validatedPending.components, composed, ctx };
};

export const saveEmailTemplate = async (
  input: SaveTemplateInput,
  options: SaveTemplateOptions = {},
): Promise<SaveTemplateResult> =>
  db.txn(
    async () => {
      const validated = await validateEmailTemplateSave(input, options);
      const components = validated.components.length
        ? await saveValidatedComponents(validated.components, validated.ctx)
        : [];
      const template = await upsertEmailTemplateRowAtOwnerScope(validated.template, validated.ctx);
      return { template, components };
    },
    { timeout: 30_000 },
  );
