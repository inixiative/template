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
import { fetchEffectiveTemplatesInOwnerScope } from '@template/email/render/fetchEffectiveTemplatesInOwnerScope';
import { fetchEmbeddingComponentSlugs } from '@template/email/render/fetchEmbeddingComponentSlugs';
import { ownerScopeKey, ownerScopeOfRow } from '@template/email/render/owner';
import { ownerCascadeWhere } from '@template/email/render/ownerCascadeWhere';
import { ownerInverseCascadeWhere } from '@template/email/render/ownerInverseCascadeWhere';
import type { OwnerScope } from '@template/email/render/types';
import {
  hasUnconditionalUnsubscribe,
  unconditionalUnsubscribeIssue,
} from '@template/email/render/unconditionalUnsubscribe';

export type EmailComponentDeleteImpact = {
  fallbackTemplateCount: number;
  degradedTemplateCount: number;
};

const fetchComponentResolutionOfTemplate = async (
  mjml: string,
  scope: OwnerScope,
  deletingComponentId: string,
  excludedComponentId?: string,
): Promise<{
  resolvesDeletingComponent: boolean;
  failures: Set<string>;
  composed: string;
}> => {
  let resolvesDeletingComponent = false;
  const failures = new Set<string>();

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
        failures.add(`${error.type}:${error.slug}`);
      },
    },
  );

  return { resolvesDeletingComponent, failures, composed };
};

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
    locale: component.locale,
    OR: [
      ...(downstreamComponentWhere ? [downstreamComponentWhere] : []),
      ...ownerCascadeWhere('EmailComponent', component).OR,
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
    fetchEffectiveTemplatesInOwnerScope([component.slug], componentScope),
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

  const fallbackByScopeKey = new Map<string, boolean>();
  let fallbackTemplateCount = 0;
  let degradedTemplateCount = 0;

  for (const { template, scope } of candidates.values()) {
    const before = await fetchComponentResolutionOfTemplate(template.mjml, scope, component.id);
    if (!before.resolvesDeletingComponent) continue;

    const scopeKey = ownerScopeKey(scope);
    let hasFallback = fallbackByScopeKey.get(scopeKey);
    if (hasFallback === undefined) {
      const fallbackMap = await fetchComponentsThroughOwnerCascade([component.slug], scope, {
        excludeComponentId: component.id,
      });
      hasFallback = Boolean(fallbackMap[component.slug]);
      fallbackByScopeKey.set(scopeKey, hasFallback);
    }

    const after = await fetchComponentResolutionOfTemplate(
      template.mjml,
      scope,
      component.id,
      component.id,
    );
    const introducedFailure = [...after.failures].some((failure) => !before.failures.has(failure));
    const brokeUnsubscribe =
      unconditionalUnsubscribeIssue(template, after.composed) !== null &&
      hasUnconditionalUnsubscribe(before.composed);

    if (hasFallback && !introducedFailure && !brokeUnsubscribe) fallbackTemplateCount++;
    else degradedTemplateCount++;
  }

  return { fallbackTemplateCount, degradedTemplateCount };
};
