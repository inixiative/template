/**
 * @atlas
 * @kind utils
 * @partOf feature:webhooks
 */
import {
  type BindableOwnerModel,
  db,
  type FalsePolymorphismRef,
  isBindableOwnerModel,
  isFalsePolymorphismRef,
  polymorphicKeyColumn,
  polymorphismConfigForModel,
  rowPolymorphicAxisPointsAt,
  webhookEnabledModels,
  webhookRelatedModels,
  wherePolymorphicPartyIsOneOf,
} from '@template/db';
import type { WebhookModel } from '@template/db/generated/client/client';
import { mapGroups } from '@template/shared/utils/mapGroups';
import type { ModelRow } from '@template/shared/utils/modelRow';
import { groupBy, keyBy, mapValues, mergeWith } from 'es-toolkit';

export type WebhookRow = Record<string, unknown> & { id: string };
export type Party = ModelRow<BindableOwnerModel>;

const axisParty = (model: WebhookModel, row: Record<string, unknown>, axis: string): Party[] => {
  const target = rowPolymorphicAxisPointsAt(row, model, axis);
  return target && isBindableOwnerModel(target.model)
    ? [{ model: target.model, id: target.id }]
    : [];
};

const partyAxes = (model: WebhookModel) =>
  (polymorphismConfigForModel(model)?.axes ?? []).map(({ field }) => field);

export const webhookPartiesOfRow = (model: WebhookModel, row: Record<string, unknown>): Party[] =>
  partyAxes(model).flatMap((axis) => axisParty(model, row, axis));

const counterparties = (
  model: WebhookModel,
  row: Record<string, unknown>,
  ownAxis: string,
): Party[] =>
  partyAxes(model)
    .filter((axis) => axis !== ownAxis)
    .flatMap((axis) => axisParty(model, row, axis));

const diedWith = (relation: Record<string, unknown>, row: WebhookRow) =>
  relation.deletedAt == null ||
  (row.deletedAt instanceof Date &&
    relation.deletedAt instanceof Date &&
    relation.deletedAt.getTime() === row.deletedAt.getTime());

export const fetchWebhookPartiesThroughRelation = async (
  ref: FalsePolymorphismRef,
  rows: WebhookRow[],
): Promise<Record<string, Party[]>> => {
  const column = polymorphicKeyColumn(ref.model, ref.axis, ref.value);
  if (!column) return {};
  const tombstones = rows.flatMap(({ deletedAt }) =>
    deletedAt instanceof Date ? [deletedAt] : [],
  );
  const relations = await db.withDeleted(() =>
    db.delegate(ref.model).findMany({
      where: {
        AND: [
          wherePolymorphicPartyIsOneOf(
            ref.model,
            ref.axis,
            rows.map((row) => ({ model: ref.value, id: row.id })),
          ),
          { OR: [{ deletedAt: null }, { deletedAt: { in: tombstones } }] },
        ],
      },
    }),
  );
  const rowsById = keyBy(rows, (item) => item.id);
  return mapValues(
    groupBy(relations, (relation) => String(relation[column])),
    (rowRelations, rowId) =>
      rowRelations
        .filter((relation) => diedWith(relation, rowsById[rowId]))
        .flatMap((relation) => counterparties(ref.model as WebhookModel, relation, ref.axis)),
  );
};

export const isWebhookModel = (model: string): model is WebhookModel =>
  (webhookEnabledModels as readonly string[]).includes(model);

export const fetchWebhookPartiesByRow = async (
  model: string,
  rows: WebhookRow[],
): Promise<[WebhookModel, Record<string, Party[]>][]> => {
  if (isWebhookModel(model)) {
    return [
      [
        model,
        mapValues(
          keyBy(rows, (item) => item.id),
          (row) => webhookPartiesOfRow(model, row),
        ),
      ],
    ];
  }
  const refs = (webhookRelatedModels[model] ?? []).filter(
    (ref): ref is FalsePolymorphismRef & { model: WebhookModel } =>
      isFalsePolymorphismRef(ref) && isWebhookModel(ref.model),
  );
  if (refs.length === 0 || rows.length === 0) return [];
  return Promise.all(
    mapGroups(
      refs,
      (item) => item.model,
      async (modelRefs, webhookModel): Promise<[WebhookModel, Record<string, Party[]>]> => {
        const partyMaps = await Promise.all(
          modelRefs.map((ref) => fetchWebhookPartiesThroughRelation(ref, rows)),
        );
        const merged = partyMaps.reduce<Record<string, Party[]>>(
          (acc, nextMap) =>
            mergeWith(acc, nextMap, (current: Party[] | undefined, next: Party[]) =>
              current ? current.concat(next) : next,
            ),
          {},
        );
        return [webhookModel, merged];
      },
    ),
  );
};
