/**
 * @atlas
 * @kind registry
 * @partOf infrastructure:prisma
 * @uses feature:email, feature:segment, primitive:shared
 */
import type { Condition } from '@inixiative/json-rules';
import {
  type DynamicRuleReference,
  db,
  dynamicRuleReferences,
  type ReferenceScope,
  type RuleReferenceRow,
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
import {
  fetchComponentsThroughOwnerCascade,
  fetchTemplateLens,
  ownerScopeOfRow,
} from '@template/email/render';
import {
  componentRuleContents,
  contentDynamicRuleReferences,
  contentReferenceScopes,
  contentRuleReferences,
  type EmailLens,
  type RuleContents,
  templateRuleContents,
} from '@template/email/rules';
import type { RuleLens, RuleReference } from '@template/shared/rules';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { chunk, uniq } from 'lodash-es';
import { HOOK_FETCH_CHUNK_SIZE } from '#/hooks/shared/hookRows';
import { emailLensFor } from '#/lib/email/emailLensFor';
import { fetchDirectEmailDependentsOfSlugs } from '#/lib/email/fetchDirectEmailDependents';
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

export type RuleReferenceSurfaceSource = ModelRow<RuleReferenceSourceModel>;

type RuleReferenceDeclaration<Lens> = {
  columns: readonly string[];
  label: (row: Row) => string;
  lens: (row: Row) => Lens | Promise<Lens>;
  storage: RuleColumnStorage<Lens>;
  degradesOnSegmentDegradation: boolean;
  /** How a newly degraded source propagates degradation to other rule-bearing sources. */
  degradationPropagation?: 'ruleReference' | 'emailComponentEmbed';
  fetchDegradedDependents?: (ids: readonly string[]) => Promise<RuleReferenceSurfaceSource[]>;
};

export type RuleReferenceSurface = Pick<
  RuleReferenceDeclaration<unknown>,
  | 'columns'
  | 'label'
  | 'degradesOnSegmentDegradation'
  | 'degradationPropagation'
  | 'fetchDegradedDependents'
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

const fetchSegmentDegradedDependents = async (
  segmentIds: readonly string[],
): Promise<RuleReferenceSurfaceSource[]> => {
  const dependents: RuleReferenceSurfaceSource[] = [];
  for (const idChunk of chunk(segmentIds, HOOK_FETCH_CHUNK_SIZE)) {
    const edges = (await db.ruleReference.findMany({
      where: {
        targetDeletedAt: null,
        targetModel: 'Segment',
        targetId: { in: idChunk },
      },
    })) as (RuleReferenceRow & { sourceModel: RuleReferenceSourceModel; sourceId: string })[];
    for (const edge of edges) {
      if (ruleReferenceTargetState(edge) !== 'existing') continue;
      if (!RULE_REFERENCE_SURFACES[edge.sourceModel].degradesOnSegmentDegradation) continue;
      dependents.push({ model: edge.sourceModel, id: edge.sourceId });
    }
  }
  return dependents;
};

const fetchEmailComponentDegradedDependents = async (
  componentIds: readonly string[],
): Promise<RuleReferenceSurfaceSource[]> => {
  const components: Pick<EmailComponent, 'id' | 'slug' | 'locale'>[] = [];
  for (const idChunk of chunk(componentIds, HOOK_FETCH_CHUNK_SIZE)) {
    components.push(
      ...(await db.emailComponent.findMany({
        where: { id: { in: idChunk } },
        select: { id: true, slug: true, locale: true },
      })),
    );
  }
  if (!components.length) return [];

  const degradedIds = new Set(components.map((component) => component.id));
  const slugsByLocale = new Map<string, Set<string>>();
  for (const component of components) {
    let slugs = slugsByLocale.get(component.locale);
    if (!slugs) {
      slugs = new Set();
      slugsByLocale.set(component.locale, slugs);
    }
    slugs.add(component.slug);
  }

  const candidates = await fetchDirectEmailDependentsOfSlugs(
    uniq(components.map((component) => component.slug)),
  );
  const dependents: RuleReferenceSurfaceSource[] = [];
  for (const candidate of candidates) {
    const localeSlugs = slugsByLocale.get(candidate.locale);
    if (!localeSlugs) continue;
    const matchingSlugs = candidate.componentSlugs.filter((slug) => localeSlugs.has(slug));
    if (!matchingSlugs.length) continue;
    const resolved = await fetchComponentsThroughOwnerCascade(
      matchingSlugs,
      ownerScopeOfRow(candidate),
    );
    if (matchingSlugs.some((slug) => resolved[slug] && degradedIds.has(resolved[slug].id))) {
      dependents.push({ model: candidate.model, id: candidate.id });
    }
  }
  return dependents;
};

const declare = <Lens>(declaration: RuleReferenceDeclaration<Lens>): RuleReferenceSurface => ({
  columns: declaration.columns,
  label: declaration.label,
  degradesOnSegmentDegradation: declaration.degradesOnSegmentDegradation,
  degradationPropagation: declaration.degradationPropagation,
  fetchDegradedDependents: declaration.fetchDegradedDependents,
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
  }),
  EmailComponent: declare({
    columns: ['mjml'],
    label: (row) => `email component '${row.slug}'`,
    lens: (row) => emailLensFor(undefined, ownerScopeOfRow(row as EmailComponent)),
    storage: storedAsMjml(componentRuleContents),
    degradesOnSegmentDegradation: true,
    degradationPropagation: 'emailComponentEmbed',
    fetchDegradedDependents: fetchEmailComponentDegradedDependents,
  }),
  Segment: declare({
    columns: ['conditions'],
    label: (row) => `segment '${row.name ?? row.id}'`,
    lens: (row) =>
      resolvedCustomerRelationshipLens((row as Segment).ownerModel, segmentOwnerId(row as Segment)),
    storage: storedAsCondition('conditions'),
    degradesOnSegmentDegradation: true,
    degradationPropagation: 'ruleReference',
    fetchDegradedDependents: fetchSegmentDegradedDependents,
  }),
  Entitlement: declare({
    columns: ['where'],
    label: (row) => `entitlement '${row.id}'`,
    lens: (row) => entitlementWhereLens((row as Entitlement).resource),
    storage: storedAsCondition('where'),
    degradesOnSegmentDegradation: false,
  }),
};

export const isRuleReferenceSourceModel = (model: string): model is RuleReferenceSourceModel =>
  model in RULE_REFERENCE_SURFACES;
