/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma, feature:segment
 */
import { ruleReferenceTargetState } from '@template/db';
import type { EmailTemplate } from '@template/db/generated/client/client';
import { expandComponentTagsWithResolutions, ownerScopeOfRow } from '@template/email/render';
import { referenceKey } from '@template/shared/rules';
import { uniq } from 'lodash-es';
import type { RuleReferenceSurfaceSource } from '#/hooks/ruleReference/fetchReferencingSources';
import { isRuleSourceNewlyDegraded } from '#/hooks/ruleReference/isRuleSourceNewlyDegraded';
import type { RuleDegradationContext } from '#/hooks/ruleReference/makeRuleDegradationContext';
import { fetchRowsById } from '#/hooks/shared/hookRows';

type EmailRenderRow = Pick<
  EmailTemplate,
  'id' | 'mjml' | 'locale' | 'ownerModel' | 'organizationId' | 'spaceId' | 'userId'
>;

const resolveEmailRuleSources = async (
  model: 'EmailComponent' | 'EmailTemplate',
  rows: readonly EmailRenderRow[],
  ctx: RuleDegradationContext,
): Promise<{
  sourcesByRowId: Map<string, RuleReferenceSurfaceSource[]>;
  uniqueSources: RuleReferenceSurfaceSource[];
}> => {
  const sourcesByRowId = new Map<string, RuleReferenceSurfaceSource[]>();
  const uniqueSources = new Map<string, RuleReferenceSurfaceSource>();

  for (const row of rows) {
    // why: stored emails may have missing or circular embeds; observe failures so resolvable edges still evaluate.
    const { componentResolutions } = await expandComponentTagsWithResolutions(
      row.mjml,
      ctx.makeCascadeComponentFetcher(ownerScopeOfRow(row)),
      { onRenderFailure: () => {} },
    );
    const resolvedComponentIds = uniq(Object.values(componentResolutions));
    const rowSources: RuleReferenceSurfaceSource[] = [
      { model, id: row.id },
      ...resolvedComponentIds.map((id) => ({ model: 'EmailComponent' as const, id })),
    ];
    for (const source of rowSources) uniqueSources.set(referenceKey(source), source);
    sourcesByRowId.set(row.id, rowSources);
  }

  return { sourcesByRowId, uniqueSources: [...uniqueSources.values()] };
};

export const fetchNewlyDegradedEmailIds = async (
  model: 'EmailComponent' | 'EmailTemplate',
  ids: readonly string[],
  ctx: RuleDegradationContext,
): Promise<Set<string>> => {
  const rows = Object.values(
    await fetchRowsById<EmailRenderRow>(model, ids, {
      id: true,
      mjml: true,
      locale: true,
      ownerModel: true,
      organizationId: true,
      spaceId: true,
      userId: true,
    }),
  );
  if (!rows.length) return new Set();

  const { sourcesByRowId, uniqueSources } = await resolveEmailRuleSources(model, rows, ctx);
  const outboundBySourceKey = await ctx.fetchOutboundEdges(uniqueSources);

  const targetSegmentIds = uniq(
    uniqueSources.flatMap((source) =>
      (outboundBySourceKey.get(referenceKey(source)) ?? []).flatMap((edge) =>
        edge.targetModel === 'Segment' && ruleReferenceTargetState(edge) === 'existing'
          ? [edge.targetId]
          : [],
      ),
    ),
  );
  const segmentStates = targetSegmentIds.length
    ? await ctx.fetchSegmentStates(targetSegmentIds)
    : undefined;

  const newlyDegraded = new Set<string>();
  for (const [rowId, rowSources] of sourcesByRowId) {
    const rowEdges = rowSources.flatMap(
      (source) => outboundBySourceKey.get(referenceKey(source)) ?? [],
    );
    if (isRuleSourceNewlyDegraded(rowEdges, ctx.removedKeys, segmentStates)) {
      newlyDegraded.add(rowId);
    }
  }
  return newlyDegraded;
};
