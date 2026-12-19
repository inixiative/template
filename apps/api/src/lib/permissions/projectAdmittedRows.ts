/**
 * @atlas
 * @kind service
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { type AccessorName, db, type HydratedRecord, hydrateMany, toModelName } from '@template/db';
import { lensFor } from '@template/db/lens';
import type { Permix } from '@template/permissions/client';
import { type Admission, recordAdmissions } from '@template/permissions/rebac';
import {
  hasUnrestrictedReadPath,
  projectReadPaths,
} from '@template/permissions/rebac/projectReadPaths';
import { uniq } from 'lodash-es';

export type EntitlementLensCache = Map<string, { resource: string; lens: unknown }>;

const fetchEntitlementLensesById = async (paths: Admission[], lenses: EntitlementLensCache) => {
  const ids = uniq(paths.flat(2).filter((id) => id !== null));
  const missing = ids.filter((id) => !lenses.has(id));
  if (!missing.length) return lenses;
  const rows = await db.withoutDeleted(() =>
    db.entitlement.findMany({
      where: { id: { in: missing }, sourceDeletedAt: null },
      select: { id: true, resource: true, lens: true },
    }),
  );
  for (const row of rows) lenses.set(row.id, row);
  return lenses;
};

const readAdmissions = (permix: Permix, model: AccessorName, record: HydratedRecord) => {
  const paths = recordAdmissions(permix, model, record, 'read');
  return paths.some((path) => path.length === 0) ? [[]] : paths;
};

export const hasUnrestrictedRead = async (
  permix: Permix,
  model: AccessorName,
  hydratedRecord: HydratedRecord,
  lenses: EntitlementLensCache,
): Promise<boolean> => {
  const paths = readAdmissions(permix, model, hydratedRecord);
  return hasUnrestrictedReadPath(paths, await fetchEntitlementLensesById(paths, lenses));
};

export const projectAdmittedRows = async (
  permix: Permix,
  model: AccessorName,
  rows: Record<string, unknown>[],
  lenses: EntitlementLensCache = new Map(),
): Promise<Record<string, unknown>[]> => {
  if (!rows.length) return [];
  if (
    rows.some(({ id }) => typeof id !== 'string') ||
    uniq(rows.map(({ id }) => id)).length !== rows.length
  )
    throw new Error('Projecting admissions requires a distinct id for each row');
  const hydrated = await hydrateMany(model, rows as HydratedRecord[]);
  const reads = hydrated.map((record, index) => ({
    row: rows[index],
    record,
    paths: readAdmissions(permix, model, record),
  }));
  return projectReadPaths(
    lensFor(toModelName(model)),
    reads,
    await fetchEntitlementLensesById(
      reads.flatMap(({ paths }) => paths),
      lenses,
    ),
  );
};
