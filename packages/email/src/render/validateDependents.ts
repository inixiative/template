/**
 * @atlas
 * @kind validator
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { CommunicationKind, EmailOwnerModel } from '@template/db/generated/client/client';
import {
  DependentTemplateError,
  type DependentTemplateIssue,
} from '@template/email/errors/DependentTemplateError';
import { expandComponentTagsFromOwnerCascade } from '@template/email/render/expandComponentTags';
import { ownerCascade, ownerWhere } from '@template/email/render/owner';
import type { LensForSlug } from '@template/email/render/save';
import type { OwnerScope } from '@template/email/render/types';
import { withoutConditionals } from '@template/email/render/withoutConditionals';
import { validateConditions } from '@template/email/validations/validateConditions';
import { validateTokens } from '@template/email/validations/validateTokens';

type EffectiveTemplate = {
  slug: string;
  mjml: string;
  subject: string;
  kind: CommunicationKind;
  ownerModel: EmailOwnerModel;
};

const effectiveTemplatesInScope = async (
  slugs: string[],
  ctx: OwnerScope,
): Promise<EffectiveTemplate[]> => {
  const cascade = ownerCascade(ctx.ownerModel);
  const rankOf = (ownerModel: EmailOwnerModel) => {
    const index = cascade.indexOf(ownerModel);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };

  // Find every template slug whose cascade winner at `ctx` transitively embeds any of `slugs`.
  // Start with all components/templates in `ctx`'s cascade that reference the frontier slugs,
  // then keep only the winning template per slug (Space beats Organization beats default) so an
  // inherited template rendered in a Space's scope is validated when Space overrides a component,
  // while a shadowed parent template is not.
  const seen = new Set<string>();
  const matchedBySlug = new Map<string, EffectiveTemplate>();
  let frontier = [...new Set(slugs)];

  while (frontier.length) {
    const batch = frontier.filter((slug) => !seen.has(slug));
    if (!batch.length) break;
    for (const slug of batch) seen.add(slug);

    const [components, templates] = await db.withoutDeleted(() =>
      Promise.all([
        db.emailComponent.findMany({
          where: {
            OR: cascade.map((tier) => ownerWhere('EmailComponent', ctx, tier)),
            componentSlugs: { hasSome: batch },
          },
        }),
        db.emailTemplate.findMany({
          where: {
            OR: cascade.map((tier) => ownerWhere('EmailTemplate', ctx, tier)),
            componentSlugs: { hasSome: batch },
          },
        }),
      ]),
    );

    frontier = components.map((component) => component.slug).filter((slug) => !seen.has(slug));

    for (const template of templates) {
      const current = matchedBySlug.get(template.slug);
      if (!current || rankOf(template.ownerModel) < rankOf(current.ownerModel)) {
        matchedBySlug.set(template.slug, template);
      }
    }
  }

  if (!matchedBySlug.size) return [];

  // Confirm no closer-tier template overrides a matched inherited template with a body that no
  // longer references the component.
  const candidateSlugs = [...matchedBySlug.keys()];
  const allAtSlugs = await db.withoutDeleted(() =>
    db.emailTemplate.findMany({
      where: {
        slug: { in: candidateSlugs },
        OR: cascade.map((tier) => ownerWhere('EmailTemplate', ctx, tier)),
      },
    }),
  );
  const winnerBySlug = new Map<string, EffectiveTemplate>();
  for (const row of allAtSlugs) {
    const current = winnerBySlug.get(row.slug);
    if (!current || rankOf(row.ownerModel) < rankOf(current.ownerModel)) {
      winnerBySlug.set(row.slug, row);
    }
  }

  return candidateSlugs
    .map((slug) => {
      const winner = winnerBySlug.get(slug);
      const matched = matchedBySlug.get(slug);
      return winner && matched && winner.ownerModel === matched.ownerModel ? winner : null;
    })
    .filter((template): template is EffectiveTemplate => template !== null);
};

const hasUnconditionalUnsubscribe = (composed: string): boolean =>
  withoutConditionals(composed).includes('{{system.unsubscribeUrl}}');

const tryExpand = async (
  expand: (mjml: string) => Promise<string>,
  mjml: string,
): Promise<string | null> => {
  try {
    return await expand(mjml);
  } catch {
    return null;
  }
};

/**
 * A component save must keep every effective template at `ctx` (both owned by `ctx` and inherited
 * into `ctx`) that embeds it valid against that template's own lens, and must not remove an
 * unconditional `{{system.unsubscribeUrl}}` from a non-system template.
 */
export const validateDependents = async (
  componentSlug: string,
  savingTemplateSlug: string | null,
  ctx: OwnerScope,
  lensFor: LensForSlug,
  expand = (mjml: string) => expandComponentTagsFromOwnerCascade(mjml, ctx),
  previousExpand?: (mjml: string) => Promise<string>,
): Promise<void> => {
  const broken: DependentTemplateIssue[] = [];
  for (const template of await effectiveTemplatesInScope([componentSlug], ctx)) {
    if (savingTemplateSlug && template.slug === savingTemplateSlug) continue;
    const lens = await lensFor(template.slug, ctx);
    if (!lens) continue;

    const composed = await expand(template.mjml);
    const issues = [
      ...validateConditions(composed, { lens }),
      ...validateTokens(composed, { lens }),
      ...validateTokens(template.subject, { lens, isSubject: true }),
    ];

    if (template.kind !== 'system' && !hasUnconditionalUnsubscribe(composed)) {
      const previousComposed = previousExpand
        ? await tryExpand(previousExpand, template.mjml)
        : null;
      if (previousComposed === null || hasUnconditionalUnsubscribe(previousComposed)) {
        issues.push({
          path: 'system.unsubscribeUrl',
          message: `Non-system email template "${template.slug}" must include an unconditional unsubscribe link {{system.unsubscribeUrl}}.`,
        });
      }
    }

    if (issues.length) broken.push({ slug: template.slug, issues });
  }
  if (broken.length) throw new DependentTemplateError(componentSlug, broken);
};
