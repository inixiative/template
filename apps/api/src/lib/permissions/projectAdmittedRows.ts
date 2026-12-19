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

const fetchEntitlementLensesById = async (paths: Admission[]) => {
  const ids = uniq(paths.flat(2).filter((id) => id !== null));
  if (!ids.length) return new Map<string, never>();
  const rows = await db.withoutDeleted(() =>
    db.entitlement.findMany({
      where: { id: { in: ids }, sourceDeletedAt: null },
      select: { id: true, resource: true, lens: true },
    }),
  );
  return new Map(rows.map((row) => [row.id, row]));
};

const readAdmissions = (permix: Permix, model: AccessorName, record: HydratedRecord) => {
  const paths = recordAdmissions(permix, model, record, 'read');
  return paths.some((path) => path.length === 0) ? [[]] : paths;
};

export const hasUnrestrictedRead = async (
  permix: Permix,
  model: AccessorName,
  hydratedRecord: HydratedRecord,
): Promise<boolean> => {
  const paths = readAdmissions(permix, model, hydratedRecord);
  return hasUnrestrictedReadPath(paths, await fetchEntitlementLensesById(paths));
};

export const projectAdmittedRows = async (
  permix: Permix,
  model: AccessorName,
  rows: Record<string, unknown>[],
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
    await fetchEntitlementLensesById(reads.flatMap(({ paths }) => paths)),
  );
};
