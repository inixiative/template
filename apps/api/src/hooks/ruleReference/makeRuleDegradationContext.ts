/**
 * @atlas
 * @kind service
 * @partOf infrastructure:prisma
 * @uses feature:segment, feature:email
 */
import { separatedKey } from '@inixiative/field-map';
import type { EmailComponent, Segment } from '@template/db/generated/client/client';
import { fetchComponentsThroughOwnerCascade, type OwnerScope } from '@template/email/render';
import { referenceKey } from '@template/shared/rules';
import { groupBy, uniq } from 'lodash-es';
import { fetchOutboundEdgesForSources } from '#/hooks/ruleReference/fetchOutboundEdgesForSources';
import type {
  RuleReferenceSourceEdgeRow,
  RuleReferenceSurfaceSource,
} from '#/hooks/ruleReference/fetchReferencingSources';
import type { SegmentBeforeAndAfterStates } from '#/hooks/ruleReference/isRuleSourceNewlyDegraded';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import {
  fetchSegmentRuleBeforeAndAfterStates,
  type SegmentRuleState,
} from '#/modules/segment/services/segmentRuleHealth';

export type RuleDegradationContext = {
  removedKeys: ReadonlySet<string>;
  fetchOutboundEdges: (
    sources: readonly RuleReferenceSurfaceSource[],
  ) => Promise<ReadonlyMap<string, RuleReferenceSourceEdgeRow[]>>;
  fetchSegmentStates: (segmentIds: readonly string[]) => Promise<SegmentBeforeAndAfterStates>;
  fetchCascadeComponents: (
    scope: OwnerScope,
  ) => (slugs: string[]) => Promise<Record<string, EmailComponent | undefined>>;
};

export const makeRuleDegradationContext = (
  removedKeys: ReadonlySet<string>,
): RuleDegradationContext => {
  const outboundBySourceKey = new Map<string, RuleReferenceSourceEdgeRow[]>();
  const attemptedSegmentIds = new Set<string>();
  const segmentBefore = new Map<string, SegmentRuleState>();
  const segmentAfter = new Map<string, SegmentRuleState>();
  const componentsByScope = new Map<string, Map<string, EmailComponent | undefined>>();

  const fetchOutboundEdges = async (
    sources: readonly RuleReferenceSurfaceSource[],
  ): Promise<ReadonlyMap<string, RuleReferenceSourceEdgeRow[]>> => {
    const missing = new Map<string, RuleReferenceSurfaceSource>();
    for (const source of sources) {
      const key = referenceKey(source);
      if (!outboundBySourceKey.has(key)) missing.set(key, source);
    }
    if (missing.size) {
      const edges = await fetchOutboundEdgesForSources([...missing.values()]);
      const grouped = groupBy(edges, (edge) =>
        referenceKey({ model: edge.sourceModel, id: edge.sourceId }),
      );
      for (const key of missing.keys()) outboundBySourceKey.set(key, grouped[key] ?? []);
    }
    return outboundBySourceKey;
  };

  const fetchSegmentStates = async (
    segmentIds: readonly string[],
  ): Promise<SegmentBeforeAndAfterStates> => {
    const missing = uniq(segmentIds).filter((id) => !attemptedSegmentIds.has(id));
    if (missing.length) {
      for (const id of missing) attemptedSegmentIds.add(id);
      const segments = Object.values(await fetchRowsById<Segment>('Segment', missing));
      if (segments.length) {
        const { before, after } = await fetchSegmentRuleBeforeAndAfterStates(segments, removedKeys);
        for (const [id, state] of before) {
          attemptedSegmentIds.add(id);
          segmentBefore.set(id, state);
        }
        for (const [id, state] of after) segmentAfter.set(id, state);
      }
    }
    return { before: segmentBefore, after: segmentAfter };
  };

  const fetchCascadeComponents = (scope: OwnerScope) => {
    const key = separatedKey(
      scope.ownerModel,
      scope.organizationId ?? '',
      scope.spaceId ?? '',
      scope.userId ?? '',
      scope.locale,
    );
    let scopeCache = componentsByScope.get(key);
    if (!scopeCache) {
      scopeCache = new Map();
      componentsByScope.set(key, scopeCache);
    }
    const cache = scopeCache;
    return async (slugs: string[]): Promise<Record<string, EmailComponent | undefined>> => {
      const missing = slugs.filter((slug) => !cache.has(slug));
      if (missing.length) {
        const fetched = await fetchComponentsThroughOwnerCascade(missing, scope);
        for (const slug of missing) cache.set(slug, fetched[slug]);
      }
      const resolved: Record<string, EmailComponent | undefined> = Object.create(null);
      for (const slug of slugs) resolved[slug] = cache.get(slug);
      return resolved;
    };
  };

  return { removedKeys, fetchOutboundEdges, fetchSegmentStates, fetchCascadeComponents };
};
