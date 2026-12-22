/**
 * @atlas
 * @kind query
 * @partOf feature:email
 * @uses infrastructure:prisma, feature:segment
 */
import { andWhere, orWhere } from '@inixiative/json-rules';
import { polymorphicKeyColumns, ruleReferenceTargetState } from '@template/db';
import type { EmailComponent, EmailTemplate, Segment } from '@template/db/generated/client/client';
import { EmailOwnerModel } from '@template/db/generated/client/enums';
import {
  expandComponentTagsWithFetcher,
  fetchComponentsThroughOwnerCascade,
  type OwnerScope,
  ownerCascade,
  ownerCascadeWhere,
  ownerScopeOfRow,
} from '@template/email/render';
import { referenceKey } from '@template/shared/rules';
import { groupBy, pick, uniq } from 'lodash-es';
import {
  fetchOutboundEdgesForSources,
  type RuleReferenceSurfaceSource,
} from '#/hooks/ruleReference/fetchReferencingSources';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { fetchDirectEmailDependents } from '#/lib/email/fetchDirectEmailDependents';
import { fetchSegmentRuleBeforeAndAfterStates } from '#/modules/segment/services/segmentRuleHealth';

type EmailScopeRow = Pick<
  EmailComponent,
  | 'id'
  | 'slug'
  | 'locale'
  | 'ownerModel'
  | 'organizationId'
  | 'spaceId'
  | 'userId'
  | 'inheritToSpaces'
>;

type EmailRenderRow = Pick<
  EmailTemplate,
  'id' | 'mjml' | 'locale' | 'ownerModel' | 'organizationId' | 'spaceId' | 'userId'
>;

const ownerScopeKey = (scope: OwnerScope): string =>
  `${scope.ownerModel}:${scope.organizationId ?? ''}:${scope.spaceId ?? ''}:${scope.userId ?? ''}:${scope.locale}`;

const inverseOwnerWhere = (
  model: 'EmailComponent' | 'EmailTemplate',
  component: EmailScopeRow,
): Record<string, unknown> => {
  const tiers = Object.values(EmailOwnerModel).filter((tier) => {
    if (!ownerCascade(tier).includes(component.ownerModel)) return false;
    if (component.ownerModel === 'Organization' && !component.inheritToSpaces && tier === 'Space') {
      return false;
    }
    return true;
  });
  const ownerKeys = pick(
    component,
    polymorphicKeyColumns(model, 'ownerModel', component.ownerModel),
  );
  return { ownerModel: { in: tiers }, ...ownerKeys };
};

export const fetchEmailComponentCandidateDependents = async (
  componentIds: readonly string[],
): Promise<RuleReferenceSurfaceSource[]> => {
  const components = Object.values(
    await fetchRowsById<EmailScopeRow>('EmailComponent', componentIds, {
      id: true,
      slug: true,
      locale: true,
      ownerModel: true,
      organizationId: true,
      spaceId: true,
      userId: true,
      inheritToSpaces: true,
    }),
  );
  if (!components.length) return [];

  const componentWhere = orWhere(
    components.map((component) =>
      andWhere([
        { locale: component.locale },
        orWhere([
          ownerCascadeWhere('EmailComponent', component),
          inverseOwnerWhere('EmailComponent', component),
        ]),
      ]),
    ),
  );
  const templateWhere = orWhere(
    components.map((component) =>
      andWhere([{ locale: component.locale }, inverseOwnerWhere('EmailTemplate', component)]),
    ),
  );

  const dependents = await fetchDirectEmailDependents(
    uniq(components.map((component) => component.slug)),
    { componentWhere, templateWhere },
  );
  return dependents.map(({ model, id }) => ({ model, id }));
};

const makeMemoizedCascadeComponentFetcher = () => {
  const cacheByScope = new Map<string, Map<string, EmailComponent | undefined>>();
  return (scope: OwnerScope) => {
    const key = ownerScopeKey(scope);
    let scopeCache = cacheByScope.get(key);
    if (!scopeCache) {
      scopeCache = new Map();
      cacheByScope.set(key, scopeCache);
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
};

export const fetchNewlyDegradedEmailIds = async (
  model: 'EmailComponent' | 'EmailTemplate',
  ids: readonly string[],
  removedKeys: ReadonlySet<string>,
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

  const fetcherForScope = makeMemoizedCascadeComponentFetcher();
  const sourcesByRowId = new Map<string, RuleReferenceSurfaceSource[]>();
  const uniqueSources = new Map<string, RuleReferenceSurfaceSource>();

  const registerSource = (source: RuleReferenceSurfaceSource) => {
    uniqueSources.set(referenceKey(source), source);
  };

  for (const row of rows) {
    const ownSource: RuleReferenceSurfaceSource = { model, id: row.id };
    const resolvedComponentIds = new Set<string>();
    const fetchForRowScope = fetcherForScope(ownerScopeOfRow(row));
    await expandComponentTagsWithFetcher(row.mjml, async (slugs) => {
      const components = await fetchForRowScope(slugs);
      for (const slug of slugs) {
        const resolved = components[slug];
        if (resolved) resolvedComponentIds.add(resolved.id);
      }
      return components;
    });
    const rowSources: RuleReferenceSurfaceSource[] = [
      ownSource,
      ...[...resolvedComponentIds].map((id) => ({ model: 'EmailComponent' as const, id })),
    ];
    for (const source of rowSources) registerSource(source);
    sourcesByRowId.set(row.id, rowSources);
  }

  const outboundEdges = await fetchOutboundEdgesForSources([...uniqueSources.values()]);
  const outboundBySourceKey = groupBy(outboundEdges, (edge) =>
    referenceKey({ model: edge.sourceModel, id: edge.sourceId }),
  );

  const referencedSegmentIds = uniq(
    outboundEdges.flatMap((edge) =>
      edge.targetModel === 'Segment' && ruleReferenceTargetState(edge) === 'existing'
        ? [edge.targetId]
        : [],
    ),
  );
  const segments = Object.values(await fetchRowsById<Segment>('Segment', referencedSegmentIds));
  const segmentStates = segments.length
    ? await fetchSegmentRuleBeforeAndAfterStates(segments, removedKeys)
    : { before: new Map(), after: new Map() };

  const hasDegradedEdge = (
    sources: readonly RuleReferenceSurfaceSource[],
    phase: 'before' | 'after',
  ): boolean => {
    const states = phase === 'before' ? segmentStates.before : segmentStates.after;
    for (const source of sources) {
      for (const edge of outboundBySourceKey[referenceKey(source)] ?? []) {
        if (ruleReferenceTargetState(edge) !== 'existing') return true;
        if (
          phase === 'after' &&
          removedKeys.has(referenceKey({ model: edge.targetModel, id: edge.targetId }))
        ) {
          return true;
        }
        if (edge.targetModel === 'Segment' && (states.get(edge.targetId)?.issues.length ?? 0) > 0) {
          return true;
        }
      }
    }
    return false;
  };

  const newlyDegraded = new Set<string>();
  for (const [rowId, rowSources] of sourcesByRowId) {
    if (!hasDegradedEdge(rowSources, 'before') && hasDegradedEdge(rowSources, 'after')) {
      newlyDegraded.add(rowId);
    }
  }
  return newlyDegraded;
};
