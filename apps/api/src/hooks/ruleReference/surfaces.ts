/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses feature:email, feature:segment, primitive:shared
 */
import type { Condition } from '@inixiative/json-rules';
import {
  type DynamicRuleReference,
  dynamicRuleReferences,
  type ReferenceScope,
  ruleReferences,
} from '@template/db';
import type {
  EmailComponent,
  EmailTemplate,
  Entitlement,
  Segment,
} from '@template/db/generated/client/client';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
import { emailLensFor } from '@template/email/registry/emailLensFor';
import { fetchTemplateLens, ownerScopeOfRow } from '@template/email/render';
import {
  componentRuleContents,
  contentDynamicRuleReferences,
  contentReferenceScopes,
  contentRuleReferences,
  type EmailLens,
  type RuleContents,
  templateRuleContents,
} from '@template/email/rules';
import { type RuleLens, type RuleReference, referenceKey } from '@template/shared/rules';
import { fetchEmailComponentCandidateDependents } from '#/hooks/ruleReference/fetchEmailComponentCandidateDependents';
import { fetchNewlyDegradedEmailIds } from '#/hooks/ruleReference/fetchNewlyDegradedEmailIds';
import {
  fetchReferencingSources,
  type RuleReferenceSurfaceSource,
} from '#/hooks/ruleReference/fetchReferencingSources';
import { isRuleSourceNewlyDegraded } from '#/hooks/ruleReference/isRuleSourceNewlyDegraded';
import type { RuleDegradationContext } from '#/hooks/ruleReference/makeRuleDegradationContext';
import { entitlementWhereLens } from '#/lib/permissions/entitlementWhereLens';
import { resolvedCustomerRelationshipLens } from '#/modules/customerRelationship/lib/resolvedCustomerRelationshipLens';
import { segmentOwnerId } from '#/modules/segment/lib/segmentOwner';

type Row = Record<string, unknown>;

export type RuleReferenceReading = {
  references: RuleReference[];
  scopes: ReferenceScope[];
  dynamic: DynamicRuleReference[];
};

type RuleColumnStorage<Lens> = (
  row: Row,
  lens: Lens,
  columns: readonly string[],
) => RuleReferenceReading;

type RuleReferenceDeclaration<Lens> = {
  columns: readonly string[];
  label: (row: Row) => string;
  lens: (row: Row) => Lens | Promise<Lens>;
  storage: RuleColumnStorage<Lens>;
  fetchCandidateDependents?: (ids: readonly string[]) => Promise<RuleReferenceSurfaceSource[]>;
  fetchNewlyDegradedIds: (
    ids: readonly string[],
    ctx: RuleDegradationContext,
  ) => Promise<Set<string>>;
};

export type RuleReferenceSurface = Pick<
  RuleReferenceDeclaration<unknown>,
  'columns' | 'label' | 'fetchCandidateDependents' | 'fetchNewlyDegradedIds'
> & {
  fetchRuleReferencesOfRow: (
    row: Row,
    judged: readonly string[],
  ) => Promise<{ references: RuleReference[]; judged: RuleReferenceReading }>;
};

const storedAsMjml =
  (contents: RuleContents<never>): RuleColumnStorage<EmailLens> =>
  (row, lens, columns) => {
    const stored = columns.flatMap((column) => contents[column]?.(row as never) ?? []);
    return {
      references: contentRuleReferences(lens, ...stored),
      scopes: contentReferenceScopes(lens, ...stored),
      dynamic: contentDynamicRuleReferences(lens, ...stored),
    };
  };

const storedAsCondition =
  (column: string): RuleColumnStorage<RuleLens> =>
  (row, lens, columns) => {
    const tree = columns.includes(column)
      ? (row[column] as Condition | null | undefined)
      : undefined;
    const references = tree ? ruleReferences(lens, tree) : [];
    return {
      references,
      scopes: [{ lens, references }],
      dynamic: tree ? dynamicRuleReferences(lens, tree) : [],
    };
  };

const fetchSegmentCandidateDependents = async (
  segmentIds: readonly string[],
): Promise<RuleReferenceSurfaceSource[]> => {
  const seenSegments = new Set(segmentIds);
  const dependents: RuleReferenceSurfaceSource[] = [];
  let frontier = [...segmentIds];

  while (frontier.length) {
    const sources = await fetchReferencingSources(
      frontier.map((id) => ({ model: 'Segment' as const, id })),
    );
    const nextFrontier: string[] = [];
    for (const source of sources) {
      dependents.push(source);
      if (source.model === 'Segment' && !seenSegments.has(source.id)) {
        seenSegments.add(source.id);
        nextFrontier.push(source.id);
      }
    }
    frontier = nextFrontier;
  }

  return dependents;
};

const fetchNewlyDegradedSegmentIds = async (
  segmentIds: readonly string[],
  ctx: RuleDegradationContext,
): Promise<Set<string>> => {
  const { before, after } = await ctx.fetchSegmentStates(segmentIds);
  const newlyDegraded = new Set<string>();
  for (const id of segmentIds) {
    if (before.get(id)?.issues.length === 0 && (after.get(id)?.issues.length ?? 0) > 0) {
      newlyDegraded.add(id);
    }
  }
  return newlyDegraded;
};

const fetchNewlyDegradedDirectEdgeIds = async (
  model: RuleReferenceSourceModel,
  ids: readonly string[],
  ctx: RuleDegradationContext,
): Promise<Set<string>> => {
  const sources = ids.map((id) => ({ model, id }));
  const outboundBySourceKey = await ctx.fetchOutboundEdges(sources);
  const newlyDegraded = new Set<string>();
  for (const source of sources) {
    const edges = outboundBySourceKey.get(referenceKey(source)) ?? [];
    if (isRuleSourceNewlyDegraded(edges, ctx.removedKeys)) newlyDegraded.add(source.id);
  }
  return newlyDegraded;
};

const declare = <Lens>(declaration: RuleReferenceDeclaration<Lens>): RuleReferenceSurface => ({
  columns: declaration.columns,
  label: declaration.label,
  fetchCandidateDependents: declaration.fetchCandidateDependents,
  fetchNewlyDegradedIds: declaration.fetchNewlyDegradedIds,
  fetchRuleReferencesOfRow: async (row, judged) => {
    const lens = await declaration.lens(row);
    return {
      references: declaration.storage(row, lens, declaration.columns).references,
      judged: declaration.storage(row, lens, judged),
    };
  },
});

export const RULE_REFERENCE_SURFACES: Record<RuleReferenceSourceModel, RuleReferenceSurface> = {
  Segment: declare({
    columns: ['conditions'],
    label: (row) => `segment '${row.name ?? row.id}'`,
    lens: (row) =>
      resolvedCustomerRelationshipLens((row as Segment).ownerModel, segmentOwnerId(row as Segment)),
    storage: storedAsCondition('conditions'),
    fetchCandidateDependents: fetchSegmentCandidateDependents,
    fetchNewlyDegradedIds: fetchNewlyDegradedSegmentIds,
  }),
  EmailComponent: declare({
    columns: ['mjml'],
    label: (row) => `email component '${row.slug}'`,
    lens: (row) => emailLensFor(undefined, ownerScopeOfRow(row as EmailComponent)),
    storage: storedAsMjml(componentRuleContents),
    fetchCandidateDependents: fetchEmailComponentCandidateDependents,
    fetchNewlyDegradedIds: (ids, ctx) => fetchNewlyDegradedEmailIds('EmailComponent', ids, ctx),
  }),
  EmailTemplate: declare({
    columns: ['subject', 'mjml'],
    label: (row) => `email template '${row.slug}'`,
    lens: async (row) => {
      const template = row as EmailTemplate;
      return emailLensFor(
        template.slug,
        ownerScopeOfRow(template),
        await fetchTemplateLens(template.slug, template),
      );
    },
    storage: storedAsMjml(templateRuleContents),
    fetchNewlyDegradedIds: (ids, ctx) => fetchNewlyDegradedEmailIds('EmailTemplate', ids, ctx),
  }),
  Entitlement: declare({
    columns: ['where'],
    label: (row) => `entitlement '${row.id}'`,
    lens: (row) => entitlementWhereLens((row as Entitlement).resource),
    storage: storedAsCondition('where'),
    fetchNewlyDegradedIds: (ids, ctx) => fetchNewlyDegradedDirectEdgeIds('Entitlement', ids, ctx),
  }),
};

export const isRuleReferenceSourceModel = (model: string): model is RuleReferenceSourceModel =>
  model in RULE_REFERENCE_SURFACES;
