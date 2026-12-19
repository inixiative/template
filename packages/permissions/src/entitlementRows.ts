/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses none
 */
import type { Condition } from '@inixiative/json-rules';
import type { EntitlementInput } from '@template/db/entitlements/entitlementRow';
import type { Prisma } from '@template/db/generated/client/client';
import { EntitlementResourceModel } from '@template/db/generated/client/enums';
import { modelOfResource, resourceOfModel } from '@template/db/utils/modelNames';
import {
  coversEntitlement,
  type EntitlementEntry,
  wellFormedEntitlements,
} from '@template/permissions/client';
import { keyBy, mapValues } from 'lodash-es';

/** A row as stored, written, or serialized to a client: what the transformer reads. */
export type EntitlementFields = {
  id?: string;
  resource: string;
  actions: string[];
  where?: unknown;
  lens?: unknown;
  sourceModel: string;
  sourceId: string;
  sourcePath?: string | null;
};

const ENTITLEMENT_RESOURCE_MODELS = new Set<string>(Object.values(EntitlementResourceModel));

export const isEntitlementResourceModel = (model: string): model is EntitlementResourceModel =>
  ENTITLEMENT_RESOURCE_MODELS.has(model);

const modelOf = (resource: string): EntitlementResourceModel =>
  modelOfResource(resource) as EntitlementResourceModel;

/** A row as the library reads it: no path or where when the row has none, actions as a map. */
export const toEntitlementEntry = (row: EntitlementFields): EntitlementEntry => ({
  resource: resourceOfModel(row.resource),
  anchor: {
    resource: resourceOfModel(row.sourceModel),
    id: row.sourceId,
    ...(row.sourcePath ? { path: row.sourcePath } : {}),
  },
  ...(row.where != null ? { where: row.where as Condition } : {}),
  actions: mapValues(keyBy(row.actions), () => true),
});

/** Two rows grant the same thing: same resource, anchor and path, `where` and actions. A lens is not part of it. */
export const isSameEntitlement = (left: EntitlementFields, right: EntitlementFields): boolean => {
  const [one, other] = [toEntitlementEntry(left), toEntitlementEntry(right)];
  return coversEntitlement(one, other) && coversEntitlement(other, one);
};

/** An entry the library hands back (a self-grant), as the row a writer stores: held actions only. */
export const toEntitlementInput = (entry: EntitlementEntry): EntitlementInput => ({
  resource: modelOf(entry.resource),
  actions: Object.entries(entry.actions)
    .filter(([, held]) => held === true)
    .map(([action]) => action),
  ...(entry.where !== undefined ? { where: entry.where as Prisma.InputJsonValue } : {}),
  sourceModel: modelOf(entry.anchor.resource),
  sourceId: entry.anchor.id,
  ...(entry.anchor.path ? { sourcePath: entry.anchor.path } : {}),
});

const grantsBelow = (row: EntitlementFields): boolean => row.where == null && row.lens == null;

/** The well-formed entries a holder's not-deleted rows grant, for the library's checks; a row nothing narrows grants below its record. */
export const entitlementEntriesOfHolder = (holder: {
  targetEntitlements?: EntitlementFields[] | null;
}): EntitlementEntry[] =>
  wellFormedEntitlements(
    (holder.targetEntitlements ?? []).map((row) => ({
      ...toEntitlementEntry(row),
      ...(row.id ? { ref: row.id } : {}),
      ...(grantsBelow(row) ? { grantsBelow: true as const } : {}),
    })),
  );
