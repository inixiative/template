/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma
 */
import { db } from '@template/db';
import type { EmailComponent, EmailTemplate } from '@template/db/generated/client/client';
import {
  type EmailTemplateComponentResolution,
  fetchComponentResolutionOfTemplate,
} from '@template/email/render/fetchComponentResolutionOfTemplate';
import { fetchDownstreamComponentScopes } from '@template/email/render/fetchDownstreamComponentScopes';
import { fetchEffectiveTemplatesInOwnerScope } from '@template/email/render/fetchEffectiveTemplatesInOwnerScope';
import { fetchEmbeddingComponentSlugs } from '@template/email/render/fetchEmbeddingComponentSlugs';
import { ownerScopeKey, ownerScopeOfRow } from '@template/email/render/owner';
import { ownerCascadeWhere } from '@template/email/render/ownerCascadeWhere';
import { ownerInverseCascadeWhere } from '@template/email/render/ownerInverseCascadeWhere';
import type { OwnerScope } from '@template/email/render/types';
import { concurrencyLimits, runAllWithConcurrencyLimit } from '@template/shared/utils';

type EmailTemplateResolvingComponent = {
  template: EmailTemplate;
  scope: OwnerScope;
  resolution: EmailTemplateComponentResolution;
};

type CandidateEntry = {
  template: EmailTemplate;
  scope: OwnerScope;
  componentIds: Set<string>;
};

export const fetchEmailTemplatesResolvingComponents = async (
  components: readonly EmailComponent[],
  excludedTemplateIds?: ReadonlySet<string>,
): Promise<EmailTemplateResolvingComponent[]> => {
  const candidates = new Map<string, CandidateEntry>();

  const recordCandidate = (
    template: EmailTemplate,
    scope: OwnerScope,
    componentId: string,
  ): void => {
    if (excludedTemplateIds?.has(template.id)) return;
    const key = `${template.id}:${ownerScopeKey(scope)}`;
    const existing = candidates.get(key);
    if (existing) existing.componentIds.add(componentId);
    else candidates.set(key, { template, scope, componentIds: new Set([componentId]) });
  };

  for (const component of components) {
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

    const [affectedSlugs, downstreamComponentScopes] = await Promise.all([
      fetchEmbeddingComponentSlugs([component.slug], chainComponentWhere),
      fetchDownstreamComponentScopes(component),
    ]);

    const scopes = [componentScope, ...downstreamComponentScopes];
    const [downstreamTemplates, effectivePerScope] = await Promise.all([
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
      runAllWithConcurrencyLimit(
        scopes.map((scope) => async () => ({
          scope,
          templates: await fetchEffectiveTemplatesInOwnerScope([component.slug], scope),
        })),
        concurrencyLimits.db,
      ),
    ]);

    for (const template of downstreamTemplates) {
      recordCandidate(template, ownerScopeOfRow(template), component.id);
    }
    for (const { scope, templates } of effectivePerScope) {
      for (const template of templates) {
        recordCandidate(template, scope, component.id);
      }
    }
  }

  const resolved: EmailTemplateResolvingComponent[] = [];
  for (const { template, scope, componentIds } of candidates.values()) {
    const resolution = await fetchComponentResolutionOfTemplate(template.mjml, scope);
    if (Object.values(resolution.componentResolutions).some((id) => componentIds.has(id))) {
      resolved.push({ template, scope, resolution });
    }
  }
  return resolved;
};
