/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailComponent, EmailTemplate } from '@template/db/generated/client/client';
import { expandComponentTagsWithFetcher } from '@template/email/render/expandComponentTags';
import { fetchComponentsThroughOwnerCascade } from '@template/email/render/fetchComponentsThroughOwnerCascade';
import { fetchEmbeddingComponentSlugs } from '@template/email/render/fetchEmbeddingComponentSlugs';
import { isPlatformEmailOwnerModel } from '@template/email/render/isPlatformEmailOwnerModel';
import {
  ownerCascade,
  ownerScopeKey,
  ownerScopeOfRow,
  ownerWhere,
} from '@template/email/render/owner';
import { ownerInverseCascadeWhere } from '@template/email/render/ownerInverseCascadeWhere';
import type { OwnerScope } from '@template/email/render/types';
import { fetchEffectiveTemplatesInOwnerScope } from '@template/email/render/validateDependents';
import {
  hasUnconditionalUnsubscribe,
  unconditionalUnsubscribeIssue,
} from '@template/email/render/withoutConditionals';

export type EmailComponentDeleteImpact = {
  fallbackTemplateCount: number;
  degradedTemplateCount: number;
};

const componentResolutionOfTemplate = async (
  mjml: string,
  scope: OwnerScope,
  deletingComponentId: string,
  excludedComponentId?: string,
): Promise<{
  resolvesDeletingComponent: boolean;
  missing: Set<string>;
  composed: string;
}> => {
  let resolvesDeletingComponent = false;
  const missing = new Set<string>();

  const composed = await expandComponentTagsWithFetcher(
    mjml,
    async (slugs) => {
      const components = await fetchComponentsThroughOwnerCascade(slugs, scope, {
        excludeComponentId: excludedComponentId,
      });
      for (const slug of slugs) {
        if (components[slug]?.id === deletingComponentId) resolvesDeletingComponent = true;
      }
      return components;
    },
    {
      onRenderFailure: (error) => {
        if (error.type === 'component_missing') missing.add(error.slug);
      },
    },
  );

  return { resolvesDeletingComponent, missing, composed };
};

/**
 * Reads the pre-delete impact of tombstoning `component` across every downstream template and
 * every inherited template effective in `component`'s owner scope. A template counts toward
 * `fallbackTemplateCount` only when a fallback component exists, introduces no newly missing
 * children, and does not drop an unconditional unsubscribe link on a non-system template.
 */
export const fetchEmailComponentDeleteImpact = async (
  component: EmailComponent,
): Promise<EmailComponentDeleteImpact> => {
  const componentScope = ownerScopeOfRow(component);
  const downstreamComponentWhere = ownerInverseCascadeWhere('EmailComponent', component, {
    includeOwnTier: true,
  });
  const downstreamTemplateWhere = ownerInverseCascadeWhere('EmailTemplate', component, {
    includeOwnTier: true,
  });

  const chainComponentWhere: Record<string, unknown> = {
    OR: [
      ...(downstreamComponentWhere
        ? [{ ...downstreamComponentWhere, locale: component.locale }]
        : []),
      ...ownerCascade(component.ownerModel).map((tier) =>
        ownerWhere('EmailComponent', componentScope, tier),
      ),
    ],
  };

  const affectedSlugs = await fetchEmbeddingComponentSlugs([component.slug], chainComponentWhere);

  const [downstreamTemplates, effectiveAtComponentScope] = await Promise.all([
    downstreamTemplateWhere
      ? db.withoutDeleted(() =>
          db.emailTemplate.findMany({
            where: {
              ...downstreamTemplateWhere,
              locale: component.locale,
              componentSlugs: { hasSome: affectedSlugs },
            },
          }),
        )
      : Promise.resolve([] as EmailTemplate[]),
    isPlatformEmailOwnerModel(component.ownerModel)
      ? Promise.resolve([] as EmailTemplate[])
      : fetchEffectiveTemplatesInOwnerScope([component.slug], componentScope),
  ]);

  const candidates = new Map<string, { template: EmailTemplate; scope: OwnerScope }>();
  for (const template of downstreamTemplates) {
    const scope = ownerScopeOfRow(template);
    candidates.set(`${template.id}:${ownerScopeKey(scope)}`, { template, scope });
  }
  for (const template of effectiveAtComponentScope) {
    candidates.set(`${template.id}:${ownerScopeKey(componentScope)}`, {
      template,
      scope: componentScope,
    });
  }

  let fallbackTemplateCount = 0;
  let degradedTemplateCount = 0;

  for (const { template, scope } of candidates.values()) {
    const before = await componentResolutionOfTemplate(template.mjml, scope, component.id);
    if (!before.resolvesDeletingComponent) continue;

    const fallbackMap = await fetchComponentsThroughOwnerCascade([component.slug], scope, {
      excludeComponentId: component.id,
    });
    const fallback = fallbackMap[component.slug];
    const after = await componentResolutionOfTemplate(
      template.mjml,
      scope,
      component.id,
      component.id,
    );
    const introducedMissing = [...after.missing].some((slug) => !before.missing.has(slug));
    const brokeUnsubscribe =
      unconditionalUnsubscribeIssue(template, after.composed) !== null &&
      hasUnconditionalUnsubscribe(before.composed);

    if (fallback && !introducedMissing && !brokeUnsubscribe) fallbackTemplateCount++;
    else degradedTemplateCount++;
  }

  return { fallbackTemplateCount, degradedTemplateCount };
};
