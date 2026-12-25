/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma, feature:segment, feature:email
 */
import type { EmailComponent, EmailTemplate } from '@template/db/generated/client/client';
import {
  type EmailTemplateComponentResolution,
  fetchComponentResolutionOfTemplate,
  fetchDownstreamComponentScopes,
  fetchEmailTemplatesResolvingComponents,
  fetchExistingTargetsOfComposedTemplate,
  fetchTemplateThroughOwnerCascade,
  ownerScopeKey,
  ownerScopeOfRow,
} from '@template/email/render';
import { type RuleReference, referenceKey } from '@template/shared/rules';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { uniq, uniqBy } from 'es-toolkit';
import { RULE_REFERENCE_SURFACES } from '#/hooks/ruleReference/surfaces';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { fetchReferenceKeysExcludingDegradedSegments } from '#/lib/email/fetchReferenceKeysExcludingDegradedSegments';

export const fetchNewlyDegradedEmailTemplateCount = async (
  inboundTemplateIds: string[],
  inboundComponentIds: string[],
  removedTemplateIds: ReadonlySet<string>,
  degradingTargetKeys: ReadonlySet<string>,
): Promise<number> => {
  const [directTemplatesById, componentsById] = await Promise.all([
    fetchRowsById<EmailTemplate>('EmailTemplate', inboundTemplateIds),
    fetchRowsById<EmailComponent>('EmailComponent', inboundComponentIds),
  ]);

  const resolvedByTemplateAndScope = new Map<
    string,
    { template: EmailTemplate; resolution: EmailTemplateComponentResolution }
  >();

  for (const { template, scope, resolution } of await fetchEmailTemplatesResolvingComponents(
    Object.values(componentsById),
    removedTemplateIds,
  )) {
    if (resolution.failures.length) continue;
    resolvedByTemplateAndScope.set(`${template.id}:${ownerScopeKey(scope)}`, {
      template,
      resolution,
    });
  }

  for (const template of Object.values(directTemplatesById)) {
    const templateScope = ownerScopeOfRow(template);
    const downstreamComponentScopes = template.componentSlugs.length
      ? await fetchDownstreamComponentScopes(template)
      : [];
    for (const scope of [templateScope, ...downstreamComponentScopes]) {
      const key = `${template.id}:${ownerScopeKey(scope)}`;
      if (resolvedByTemplateAndScope.has(key)) continue;
      if (scope !== templateScope) {
        const winner = await fetchTemplateThroughOwnerCascade(template.slug, scope);
        if (winner?.id !== template.id) continue;
      }
      const resolution = await fetchComponentResolutionOfTemplate(template.mjml, scope);
      if (resolution.failures.length) continue;
      resolvedByTemplateAndScope.set(key, { template, resolution });
    }
  }

  const affectedCandidates: {
    templateId: string;
    references: RuleReference[];
    existingTargetKeys: Set<string>;
  }[] = [];
  const allExistingTargets: RuleReference[] = [];

  for (const { template, resolution } of resolvedByTemplateAndScope.values()) {
    const { references } = await RULE_REFERENCE_SURFACES.EmailTemplate.fetchRuleReferencesOfRow(
      { ...template, mjml: resolution.composed },
      [],
    );
    if (!references.some((reference) => degradingTargetKeys.has(referenceKey(reference)))) continue;

    const existingTargets = await fetchExistingTargetsOfComposedTemplate(
      template.id,
      uniq(Object.values(resolution.componentResolutions)),
    );
    allExistingTargets.push(...existingTargets);
    affectedCandidates.push({
      templateId: template.id,
      references,
      existingTargetKeys: new Set(existingTargets.map(referenceKey)),
    });
  }

  const healthyTargetKeys = await fetchReferenceKeysExcludingDegradedSegments(
    uniqBy(allExistingTargets, referenceKey),
  );

  return uniqMap(
    affectedCandidates.filter(({ references, existingTargetKeys }) =>
      references.every((reference) => {
        const key = referenceKey(reference);
        return existingTargetKeys.has(key) && healthyTargetKeys.has(key);
      }),
    ),
    (candidate) => candidate.templateId,
  ).length;
};
