/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma, primitive:authz
 * @uses none
 */

import { anchorKey, type EntitlementAnchors } from '@template/db/entitlements/entitlementAnchors';
import type { Entitlement, Prisma } from '@template/db/generated/client/client';
import type {
  EntitlementResourceModel,
  EntitlementTargetModel,
} from '@template/db/generated/client/enums';
import { polymorphicArmColumnValues } from '@template/db/utils/polymorphicArmColumns';
import type { ModelRow } from '@template/shared/utils/modelRow';

export type EntitlementTarget = ModelRow<EntitlementTargetModel>;

/** What a writer gives for one row: the target and the typed foreign keys are filled in. */
export type EntitlementInput = {
  resource: EntitlementResourceModel;
  actions: string[];
  where?: Prisma.InputJsonValue | null;
  sourceModel: EntitlementResourceModel;
  sourceId: string;
  sourcePath?: string | null;
  lens?: Prisma.InputJsonValue | null;
};

export type StoredEntitlement = Pick<
  Entitlement,
  'resource' | 'actions' | 'where' | 'lens' | 'sourceModel' | 'sourceId' | 'sourcePath'
>;

/** The holder a row is stored on, as read: a member arm takes its owner chain off it. */
export type EntitlementHolder = {
  model: EntitlementTargetModel;
  row: Record<string, unknown> & { id: string };
};

/**
 * The rows that store inputs on a holder, with each arm's keys and plain ids, and the anchor's
 * tombstone copied. The writer has checked that every anchor exists (`missingAnchors`).
 */
export const toEntitlementCreateData = (
  inputs: EntitlementInput[],
  holder: EntitlementHolder,
  anchors: EntitlementAnchors,
): Prisma.EntitlementUncheckedCreateInput[] => {
  const targetColumnValues = polymorphicArmColumnValues(
    'Entitlement',
    'targetModel',
    holder.model,
    holder.row,
  );
  return inputs.map(({ where, sourcePath, lens, ...input }) => {
    const anchor = anchors[anchorKey(input)];
    if (!anchor) throw new Error(`${input.sourceModel} ${input.sourceId} not found`);
    return {
      ...input,
      ...(where != null ? { where } : {}),
      ...(lens != null ? { lens } : {}),
      sourcePath: sourcePath ?? null,
      ...polymorphicArmColumnValues('Entitlement', 'sourceModel', input.sourceModel, anchor),
      sourceDeletedAt: (anchor.deletedAt as Date | null | undefined) ?? null,
      targetModel: holder.model,
      targetId: holder.row.id,
      ...targetColumnValues,
    };
  });
};
