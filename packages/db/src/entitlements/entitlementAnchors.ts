/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma, primitive:authz
 * @uses none
 */
import { db } from '@template/db/client';
import type { EntitlementInput } from '@template/db/entitlements/entitlementRow';
import { uniqMap } from '@template/shared/utils/uniqMap';

type Row = Record<string, unknown>;

/** Anchor rows by `anchorKey`, tombstones included. */
export type EntitlementAnchors = Record<string, Row>;

export const anchorKey = ({
  sourceModel,
  sourceId,
}: Pick<EntitlementInput, 'sourceModel' | 'sourceId'>) => `${sourceModel}:${sourceId}`;

/** Every anchor the inputs name, one read per anchor model; a missing key is an anchor that does not exist. */
export const fetchEntitlementAnchors = async (
  inputs: EntitlementInput[],
): Promise<EntitlementAnchors> => {
  const anchors: EntitlementAnchors = {};
  for (const [sourceModel, group] of Map.groupBy(inputs, (item) => item.sourceModel)) {
    const rows = (await db.withDeleted(() =>
      db.delegate(sourceModel).findMany({
        where: { id: { in: uniqMap(group, (input) => input.sourceId) } },
      }),
    )) as Row[];
    for (const row of rows) anchors[`${sourceModel}:${String(row.id)}`] = row;
  }
  return anchors;
};

export const missingAnchors = (
  inputs: EntitlementInput[],
  anchors: EntitlementAnchors,
): EntitlementInput[] => inputs.filter((input) => !anchors[anchorKey(input)]);
