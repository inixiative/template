/**
 * @atlas
 * @kind utils
 * @partOf primitive:authz
 * @uses none
 */
import { type Lens, type LensNarrowing, projectRows, type Row } from '@inixiative/json-rules';
import type { Admission, Chain } from '@inixiative/permissions';
import {
  intersectProjections,
  mergeProjections,
} from '@template/permissions/lens/mergeProjections';
import { parseEntitlementLens } from '@template/permissions/rebac/parseEntitlementLens';
import { groupBy, memoize } from 'lodash-es';

type EntitlementLensesById = ReadonlyMap<string, { resource: string; lens: unknown }>;
type RowAdmission = { row: Row; record: Row; paths: Admission[] };

export const hasUnrestrictedReadPath = (paths: Admission[], entitlements: EntitlementLensesById) =>
  paths.some((path) =>
    path.every((chain) => chain.every((id) => id !== null && entitlements.get(id)?.lens === null)),
  );

const makeLensOfChain = (base: Lens, entitlements: EntitlementLensesById) => {
  const layerOf = memoize((id: string) => {
    const entitlement = entitlements.get(id);
    if (!entitlement) return null;
    if (entitlement.lens === null) return base;
    if (entitlement.resource !== base.model) return null;
    const result = parseEntitlementLens(base, entitlement.lens);
    return 'error' in result ? null : result.narrowing;
  });
  return (chain: Chain) => {
    let parent: Lens | LensNarrowing = base;
    for (const id of chain.toReversed()) {
      const layer = id !== null && layerOf(id);
      if (!layer) return null;
      if ('parent' in layer) parent = { ...layer, parent };
    }
    return parent;
  };
};

export const projectReadPaths = (
  base: Lens,
  rowAdmissions: RowAdmission[],
  entitlements: EntitlementLensesById,
): Row[] => {
  const lensOf = makeLensOfChain(base, entitlements);
  const visible = new Map<unknown, Row>();
  for (const group of Object.values(groupBy(rowAdmissions, ({ paths }) => JSON.stringify(paths)))) {
    const paths = group[0].paths;
    const rows = group.map(({ row }) => row);
    if (hasUnrestrictedReadPath(paths, entitlements)) {
      for (const row of rows) visible.set(row.id, row);
      continue;
    }
    const records = group.map(({ record }) => record);
    const projections = paths.flatMap((path) => {
      const lenses = path.map(lensOf);
      if (lenses.includes(null)) return [];
      const pieces = lenses.flatMap((lens) =>
        lens && lens !== base ? [{ lens, rows: projectRows(lens, records) }] : [],
      );
      const [first] = pieces;
      if (!first) return [];
      const shown = intersectProjections(rows, [...pieces, { lens: first.lens, rows }]);
      return [{ path: JSON.stringify(path), lens: first.lens, rows: shown }];
    });
    const merged =
      projections.length === 1 ? projections[0].rows : mergeProjections(rows, projections).rows;
    for (const row of merged) visible.set(row.id, row);
  }
  return rowAdmissions.map(({ row }) => visible.get(row.id)).filter((row) => row !== undefined);
};
