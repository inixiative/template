/**
 * @atlas
 * @kind validator
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { accessorOfResource, db, type HydratedRecord, hydrateMany } from '@template/db';
import type { EntitlementEntry, Permix } from '@template/permissions';
import {
  canGrantEntitlement,
  entitlementProblem,
  pseudoRecordsOfEntitlement,
  schemaMap,
} from '@template/permissions/rebac';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { groupBy, isPlainObject, mapValues, memoize, omit } from 'es-toolkit';
import { makeError } from '#/lib/errors';

const ACCESS_FIELDS = [
  'readAccess',
  'operateAccess',
  'effectiveReadAccess',
  'effectiveOperateAccess',
] as const;

// why: access columns are mutable; an anchor-level grant must hold even if access later tightens to private.
const withoutAccessFields = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutAccessFields);
  if (isPlainObject(value)) {
    return mapValues(omit(value as Record<string, unknown>, ACCESS_FIELDS), withoutAccessFields);
  }
  return value;
};

const fetchGrantAnchors = async (anchorResource: string, entries: EntitlementEntry[]) => {
  const model = accessorOfResource(anchorResource);
  const ids = uniqMap(entries, ({ anchor }) => anchor.id);
  const rows = (await db
    .delegate(model)
    .findMany({ where: { id: { in: ids } } })) as HydratedRecord[];
  const anchors = await hydrateMany(model, rows);
  return new Map(anchors.map((row) => [row.id, withoutAccessFields(row) as HydratedRecord]));
};

const pseudoRecordsOf = (entry: EntitlementEntry, anchor: HydratedRecord | undefined) => {
  if (!anchor)
    throw makeError({
      status: 422,
      message: `No ${entry.anchor.resource} ${entry.anchor.id} to grant from`,
    });
  const pseudoRecords = pseudoRecordsOfEntitlement(schemaMap, entry, anchor);
  if (!pseudoRecords)
    throw makeError({
      status: 422,
      message: `${entry.resource} does not reach ${entry.anchor.resource} by ${entry.anchor.path ?? 'no path'}: anchor on its tree`,
    });
  return pseudoRecords as HydratedRecord[];
};

const describeEntry = ({ resource, anchor, actions }: EntitlementEntry) =>
  `${Object.keys(actions).join(', ')} on ${resource} at ${anchor.resource} ${anchor.id}${anchor.path ? ` by ${anchor.path}` : ''}`;

export const validateEntitlementGrants = async (
  writer: Permix,
  entries: EntitlementEntry[],
): Promise<void> => {
  // why: load a resource on its first valid entry so a later bad resource cannot mask a denial.
  const byAnchorResource = groupBy(entries, (item) => item.anchor.resource);
  const fetchAnchors = memoize((anchorResource: string) =>
    fetchGrantAnchors(anchorResource, byAnchorResource[anchorResource]),
  );
  for (const entry of entries) {
    const problem = entitlementProblem(entry);
    if (problem) throw makeError({ status: 422, message: problem });
    const anchors = await fetchAnchors(entry.anchor.resource);
    for (const pseudoRecord of pseudoRecordsOf(entry, anchors.get(entry.anchor.id)))
      if (!canGrantEntitlement(writer, entry, pseudoRecord))
        throw makeError({
          status: 403,
          message: `A delegate holds your permissions or less: you cannot give ${describeEntry(entry)}`,
        });
  }
};
