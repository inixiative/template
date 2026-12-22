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
  ruleReferenceTargetState,
} from '@template/db';
import type {
  EmailComponent,
  EmailTemplate,
  Entitlement,
  Segment,
} from '@template/db/generated/client/client';
import type { RuleReferenceSourceModel } from '@template/db/generated/client/enums';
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
import { groupBy } from 'lodash-es';
import {
  fetchEmailComponentCandidateDependents,
  fetchNewlyDegradedEmailIds,
} from '#/hooks/ruleReference/emailDegradation';
import {
  fetchOutboundEdgesForSources,
  fetchReferencingSources,
  type RuleReferenceSurfaceSource,
} from '#/hooks/ruleReference/fetchReferencingSources';
import { fetchRowsById } from '#/hooks/shared/hookRows';
import { emailLensFor } from '#/lib/email/emailLensFor';
import { entitlementWhereLens } from '#/lib/permissions/entitlementWhereLens';
import { resolvedCustomerRelationshipLens } from '#/modules/customerRelationship/lib/resolvedCustomerRelationshipLens';
import { segmentOwnerId } from '#/modules/segment/lib/segmentOwner';
import { fetchSegmentRuleBeforeAndAfterStates } from '#/modules/segment/services/segmentRuleHealth';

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
  degradesOnSegmentDegradation: boolean;
  fetchCandidateDependents?: (ids: readonly string[]) => Promise<RuleReferenceSurfaceSource[]>;
  fetchNewlyDegradedIds: (
    ids: readonly string[],
    removedKeys: ReadonlySet<string>,
  ) => Promise<Set<string>>;
};

export type RuleReferenceSurface = Pick<
  RuleReferenceDeclaration<unknown>,
  | 'columns'
  | 'label'
  | 'degradesOnSegmentDegradation'
  | 'fetchCandidateDependents'
  | 'fetchNewlyDegradedIds'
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
  const sources = await fetchReferencingSources(
    segmentIds.map((id) => ({ model: 'Segment' as const, id })),
  );
  return sources.filter(
    (source) => RULE_REFERENCE_SURFACES[source.model].degradesOnSegmentDegradation,
  );
};

const fetchNewlyDegradedSegmentIds = async (
  segmentIds: readonly string[],
  removedKeys: ReadonlySet<string>,
): Promise<Set<string>> => {
  const segments = Object.values(await fetchRowsById<Segment>('Segment', segmentIds));
  if (!segments.length) return new Set();
  const { before, after } = await fetchSegmentRuleBeforeAndAfterStates(segments, removedKeys);
  const newlyDegraded = new Set<string>();
  for (const segment of segments) {
    if (
      before.get(segment.id)?.issues.length === 0 &&
      (after.get(segment.id)?.issues.length ?? 0) > 0
    ) {
      newlyDegraded.add(segment.id);
    }
  }
  return newlyDegraded;
};

const fetchNewlyDegradedEntitlementIds = async (
  entitlementIds: readonly string[],
  removedKeys: ReadonlySet<string>,
): Promise<Set<string>> => {
  const outboundById = groupBy(
    await fetchOutboundEdgesForSources(
      entitlementIds.map((id) => ({ model: 'Entitlement' as const, id })),
    ),
    'sourceId',
  );
  const newlyDegraded = new Set<string>();
  for (const id of entitlementIds) {
    const edges = outboundById[id] ?? [];
    if (edges.some((edge) => ruleReferenceTargetState(edge) !== 'existing')) continue;
    if (
      edges.some((edge) =>
        removedKeys.has(referenceKey({ model: edge.targetModel, id: edge.targetId })),
      )
    ) {
      newlyDegraded.add(id);
    }
  }
  return newlyDegraded;
};

const declare = <Lens>(declaration: RuleReferenceDeclaration<Lens>): RuleReferenceSurface => ({
  columns: declaration.columns,
  label: declaration.label,
  degradesOnSegmentDegradation: declaration.degradesOnSegmentDegradation,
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
    degradesOnSegmentDegradation: true,
    fetchNewlyDegradedIds: (ids, removedKeys) =>
      fetchNewlyDegradedEmailIds('EmailTemplate', ids, removedKeys),
  }),
  EmailComponent: declare({
    columns: ['mjml'],
    label: (row) => `email component '${row.slug}'`,
    lens: (row) => emailLensFor(undefined, ownerScopeOfRow(row as EmailComponent)),
    storage: storedAsMjml(componentRuleContents),
    degradesOnSegmentDegradation: true,
    fetchCandidateDependents: fetchEmailComponentCandidateDependents,
    fetchNewlyDegradedIds: (ids, removedKeys) =>
      fetchNewlyDegradedEmailIds('EmailComponent', ids, removedKeys),
  }),
  Segment: declare({
    columns: ['conditions'],
    label: (row) => `segment '${row.name ?? row.id}'`,
    lens: (row) =>
      resolvedCustomerRelationshipLens((row as Segment).ownerModel, segmentOwnerId(row as Segment)),
    storage: storedAsCondition('conditions'),
    degradesOnSegmentDegradation: true,
    fetchCandidateDependents: fetchSegmentCandidateDependents,
    fetchNewlyDegradedIds: fetchNewlyDegradedSegmentIds,
  }),
  Entitlement: declare({
    columns: ['where'],
    label: (row) => `entitlement '${row.id}'`,
    lens: (row) => entitlementWhereLens((row as Entitlement).resource),
    storage: storedAsCondition('where'),
    degradesOnSegmentDegradation: false,
    fetchNewlyDegradedIds: fetchNewlyDegradedEntitlementIds,
  }),
};

export const isRuleReferenceSourceModel = (model: string): model is RuleReferenceSourceModel =>
  model in RULE_REFERENCE_SURFACES;
