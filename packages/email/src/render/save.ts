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
import { visitTemplateBlocks } from '@template/email/render/conditionParser';
import { decomposeNodes } from '@template/email/render/decompose';
import { expandComponentTagsFromOwnerCascade } from '@template/email/render/expandComponentTags';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import { collectSlugsFromNodes } from '@template/email/render/nodes';
import { parseBlocks } from '@template/email/render/parseBlocks';
import { saveComponents } from '@template/email/render/saveComponents';
import type { OwnerScope } from '@template/email/render/types';
import { upsertEmailTemplateRowAtOwnerScope } from '@template/email/render/upsertEmailTemplateRowAtOwnerScope';
import { validateDependents } from '@template/email/render/validateDependents';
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

export type LensForSlug = (slug: string, owner: OwnerScope) => Promise<EmailLens | undefined>;

export type SaveTemplateOptions = {
  lens?: EmailLens;
  lensFor?: LensForSlug;
  assertCanWriteComponents?: (
    components: readonly Pick<EmailComponent, 'slug' | 'locale'>[],
  ) => Promise<void>;
};

const withoutConditionals = (mjml: string): string => {
  let out = '';
  visitTemplateBlocks<boolean>(
    mjml,
    {
      text: (text, { state: isNested }) => {
        if (!isNested) out += text;
      },
      branch: () => true,
      loop: () => true,
    },
    { bindings: new Map(), state: false },
  );
  return out;
};

export const ownerScopeOf = (input: SaveTemplateInput): OwnerScope => ({
  ownerModel: input.ownerModel,
  organizationId: input.organizationId,
  spaceId: input.spaceId,
  userId: input.userId,
  locale: input.locale ?? 'en',
});

export const saveEmailTemplate = async (
  input: SaveTemplateInput,
  options: SaveTemplateOptions = {},
): Promise<SaveTemplateResult> => {
  await validateMjml(input.mjml);
  const nodes = parseBlocks(input.mjml);
  assertValidConditions(input.mjml, { lens: options.lens });
  if (input.subject) assertValidConditions(input.subject, { isSubject: true, lens: options.lens });

  const ctx = ownerScopeOf(input);

  const slugs = collectSlugsFromNodes(nodes);

  return db.txn(
    async () => {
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

      for (const component of finalComponents) {
        await validateNoCycle(component.slug, component.componentSlugs ?? [], ctx);
      }

      if (finalComponents.length) await options.assertCanWriteComponents?.(finalComponents);
      const components = finalComponents.length
        ? await saveComponents(finalComponents, ctx, options.lens)
        : [];
      const template = await upsertEmailTemplateRowAtOwnerScope(finalTemplate, ctx);
      await assertNoOverrideIsPinnedToChangingKind(template);

      const composed = await expandComponentTagsFromOwnerCascade(template.mjml, ctx);
      assertValidConditions(composed, { lens: options.lens });
      assertValidTokens(composed, { lens: options.lens });
      if (template.subject)
        assertValidTokens(template.subject, { lens: options.lens, isSubject: true });

      if (template.kind && template.kind !== 'system') {
        if (!withoutConditionals(composed).includes('{{system.unsubscribeUrl}}')) {
          throw new TokenValidationError([
            {
              path: 'system.unsubscribeUrl',
              message: `Non-system email template "${template.slug}" must include an unconditional unsubscribe link {{system.unsubscribeUrl}}.`,
            },
          ]);
        }
      }

      if (options.lensFor) {
        for (const component of components)
          await validateDependents(component.slug, template.slug, ctx, options.lensFor);
      }

      return { template, components };
    },
    { timeout: 30_000 },
  );
};
