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
import { EmailOwnerModel as EmailOwnerModelEnum } from '@template/db/generated/client/enums';
import { expandComponentTagsWithFetcher } from '@template/email/render/expandComponentTags';
import {
  ownerCascade,
  ownerScopeOfRow,
  ownerTierWhere,
  ownerWhere,
} from '@template/email/render/owner';
import { parseBlocks } from '@template/email/render/parseBlocks';
import type { OwnerScope } from '@template/email/render/types';
import { isNil, omitBy } from 'lodash-es';

export type EmailComponentDeleteImpact = {
  unshadowedTemplateCount: number;
  degradedTemplateCount: number;
};

const scopeKeyOf = (scope: OwnerScope): string =>
  `${scope.ownerModel}:${scope.organizationId ?? ''}:${scope.spaceId ?? ''}:${scope.userId ?? ''}:${scope.locale}`;

const componentMatchesTier = (
  component: EmailComponent,
  scope: OwnerScope,
  tier: EmailOwnerModel,
): boolean => {
  if (component.ownerModel !== tier) return false;
  switch (tier) {
    case 'default':
    case 'admin':
      return true;
    case 'Organization':
      if (component.organizationId !== scope.organizationId) return false;
      return scope.ownerModel === 'Space' ? component.inheritToSpaces : true;
    case 'Space':
      return (
        component.organizationId === scope.organizationId && component.spaceId === scope.spaceId
      );
    case 'User':
      return component.userId === scope.userId;
    case 'OrganizationUser':
      return component.organizationId === scope.organizationId && component.userId === scope.userId;
    case 'SpaceUser':
      return (
        component.organizationId === scope.organizationId &&
        component.spaceId === scope.spaceId &&
        component.userId === scope.userId
      );
  }
};

const resolveComponentInScope = (
  componentsBySlug: ReadonlyMap<string, EmailComponent[]>,
  slug: string,
  scope: OwnerScope,
  excludeId?: string,
): EmailComponent | undefined => {
  const candidates = componentsBySlug.get(slug);
  if (!candidates?.length) return undefined;
  for (const tier of ownerCascade(scope.ownerModel)) {
    const match = candidates.find(
      (candidate) => candidate.id !== excludeId && componentMatchesTier(candidate, scope, tier),
    );
    if (match) return match;
  }
  return undefined;
};

const inverseCascadeTemplatesWhere = (component: EmailComponent): Record<string, unknown> => {
  if (component.ownerModel === 'admin') {
    return { locale: component.locale, ownerModel: 'admin' };
  }
  if (component.ownerModel === 'default') {
    return { locale: component.locale, ownerModel: { not: 'admin' } };
  }
  if (component.ownerModel === 'Organization' && !component.inheritToSpaces) {
    return ownerWhere('EmailTemplate', ownerScopeOfRow(component));
  }
  const reachableTiers = Object.values(EmailOwnerModelEnum).filter((tier) =>
    ownerCascade(tier).includes(component.ownerModel),
  );
  const ownerKeys = omitBy(ownerTierWhere('EmailTemplate', component), isNil);
  return {
    ...ownerKeys,
    locale: component.locale,
    ownerModel: { in: reachableTiers },
  };
};

const evaluateTemplate = async (
  mjml: string,
  scope: OwnerScope,
  componentsBySlug: ReadonlyMap<string, EmailComponent[]>,
  targetId: string,
  excludeId?: string,
): Promise<{ usedTarget: boolean; missing: Set<string> }> => {
  let usedTarget = false;
  const missing = new Set<string>();

  await expandComponentTagsWithFetcher(
    mjml,
    async (slugs) => {
      const out: Record<string, { mjml: string } | undefined> = Object.create(null);
      for (const slug of slugs) {
        const resolved = resolveComponentInScope(componentsBySlug, slug, scope, excludeId);
        if (resolved) {
          if (resolved.id === targetId) usedTarget = true;
          out[slug] = resolved;
        }
      }
      return out;
    },
    {
      onRenderFailure: (error) => {
        if (error.type === 'component_missing') missing.add(error.slug);
      },
    },
  );

  return { usedTarget, missing };
};

/**
 * Computes the pre-delete impact of tombstoning `component` across every template that actually
 * resolves it (both templates owned in its inverse owner cascade and inherited parent templates
 * rendered in its owner scope). A fallback counts as `unshadowed` only when it composes with no
 * newly missing child components; otherwise the template is counted as `degraded`.
 */
export const computeEmailComponentDeleteImpact = async (
  component: EmailComponent,
): Promise<EmailComponentDeleteImpact> => {
  const componentScope = ownerScopeOfRow(component);
  const cascade = ownerCascade(component.ownerModel);

  const [downstreamTemplates, inheritedTemplates, allLocaleComponents] = await db.withoutDeleted(
    () =>
      Promise.all([
        db.emailTemplate.findMany({ where: inverseCascadeTemplatesWhere(component) }),
        component.ownerModel === 'default' || component.ownerModel === 'admin'
          ? Promise.resolve([] as EmailTemplate[])
          : db.emailTemplate.findMany({
              where: {
                OR: cascade
                  .slice(1)
                  .map((tier) => ownerWhere('EmailTemplate', componentScope, tier)),
              },
            }),
        db.emailComponent.findMany({
          where: {
            locale: component.locale,
            ...(component.ownerModel === 'admin'
              ? { ownerModel: { in: ['admin', 'default'] } }
              : { ownerModel: { not: 'admin' } }),
          },
        }),
      ]),
  );

  const componentsBySlug = new Map<string, EmailComponent[]>();
  for (const row of allLocaleComponents) {
    const list = componentsBySlug.get(row.slug);
    if (list) list.push(row);
    else componentsBySlug.set(row.slug, [row]);
  }

  // Collect candidate (template, evalScope) pairs:
  // 1. Every downstream template evaluated in its own owner scope.
  // 2. For non-platform component overrides (e.g. a Space overriding a footer), every effective
  //    inherited template (not shadowed at `component`'s own tier) evaluated in `componentScope`.
  const candidates = new Map<string, { template: EmailTemplate; scope: OwnerScope }>();
  const ownTierSlugs = new Set<string>();
  const componentScopeKey = scopeKeyOf(componentScope);

  for (const template of downstreamTemplates) {
    const scope = ownerScopeOfRow(template);
    const key = `${template.id}:${scopeKeyOf(scope)}`;
    candidates.set(key, { template, scope });
    if (scopeKeyOf(scope) === componentScopeKey) ownTierSlugs.add(template.slug);
  }

  if (inheritedTemplates.length) {
    const rankOf = (ownerModel: EmailOwnerModel) => {
      const idx = cascade.indexOf(ownerModel);
      return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
    };
    const winningInheritedBySlug = new Map<string, EmailTemplate>();
    for (const template of inheritedTemplates) {
      if (ownTierSlugs.has(template.slug)) continue;
      const current = winningInheritedBySlug.get(template.slug);
      if (!current || rankOf(template.ownerModel) < rankOf(current.ownerModel)) {
        winningInheritedBySlug.set(template.slug, template);
      }
    }
    for (const template of winningInheritedBySlug.values()) {
      const key = `${template.id}:${componentScopeKey}`;
      if (!candidates.has(key)) candidates.set(key, { template, scope: componentScope });
    }
  }

  let unshadowedTemplateCount = 0;
  let degradedTemplateCount = 0;

  for (const { template, scope } of candidates.values()) {
    try {
      parseBlocks(template.mjml);
    } catch {
      continue;
    }

    const before = await evaluateTemplate(template.mjml, scope, componentsBySlug, component.id);
    if (!before.usedTarget) continue;

    const fallback = resolveComponentInScope(componentsBySlug, component.slug, scope, component.id);
    const after = await evaluateTemplate(
      template.mjml,
      scope,
      componentsBySlug,
      component.id,
      component.id,
    );
    const introducedMissing = [...after.missing].some((slug) => !before.missing.has(slug));

    if (fallback && !introducedMissing) unshadowedTemplateCount++;
    else degradedTemplateCount++;
  }

  return { unshadowedTemplateCount, degradedTemplateCount };
};
