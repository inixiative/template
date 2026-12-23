/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma, feature:segment, feature:email
 */
import type { EmailComponent, EmailTemplate } from '@template/db/generated/client/client';
import {
  fetchComponentResolutionOfTemplate,
  fetchEmailTemplatesResolvingComponents,
  fetchExistingTargetsOfComposedTemplate,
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
    { template: EmailTemplate; composed: string; componentIds: string[] }
  >();

  for (const { template, scope, resolution } of await fetchEmailTemplatesResolvingComponents(
    Object.values(componentsById),
    removedTemplateIds,
  )) {
    if (resolution.failures.length) continue;
    resolvedByTemplateAndScope.set(`${template.id}:${ownerScopeKey(scope)}`, {
      template,
      composed: resolution.composed,
      componentIds: uniq(Object.values(resolution.componentResolutions)),
    });
  }

  for (const template of Object.values(directTemplatesById)) {
    if (removedTemplateIds.has(template.id)) continue;
    const scope = ownerScopeOfRow(template);
    const key = `${template.id}:${ownerScopeKey(scope)}`;
    if (resolvedByTemplateAndScope.has(key)) continue;
    const resolution = await fetchComponentResolutionOfTemplate(template.mjml, scope);
    if (resolution.failures.length) continue;
    resolvedByTemplateAndScope.set(key, {
      template,
      composed: resolution.composed,
      componentIds: uniq(Object.values(resolution.componentResolutions)),
    });
  }

  const affectedCandidates: {
    templateId: string;
    references: RuleReference[];
    existingTargetKeys: Set<string>;
  }[] = [];
  const allExistingTargets: RuleReference[] = [];

  for (const { template, composed, componentIds } of resolvedByTemplateAndScope.values()) {
    const { references } = await RULE_REFERENCE_SURFACES.EmailTemplate.fetchRuleReferencesOfRow(
      { ...template, mjml: composed },
      [],
    );
    if (!references.some((reference) => degradingTargetKeys.has(referenceKey(reference)))) continue;

    const existingTargets = await fetchExistingTargetsOfComposedTemplate(template.id, componentIds);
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
