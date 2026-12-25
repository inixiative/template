/**
 * @atlas
 * @kind validation
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:errors
 */
import { separatedKey } from '@inixiative/field-map';
import { db, polymorphicArmColumns } from '@template/db';
import type { ResourceBinding } from '@template/db/generated/client/client';
import { groupBy, mapValues, uniqBy } from 'es-toolkit';
import { makeError } from '#/lib/errors';
import type { ResourceBindingTargetColumns } from '#/modules/resourceBinding/validations/resolveResourceBindingTarget';

export type SingleCardinalityEntry = {
  scopeKey: string;
  where: Record<string, string>;
  targetModel: string;
  bindingType: string;
  rowId?: string;
};

export const validateTargetsNotDeleted = async (
  targets: ResourceBindingTargetColumns[],
): Promise<void> => {
  const uniqueTargets = uniqBy(
    targets.flatMap((target) => {
      if (!target.targetModel) return [];
      const where = mapValues(
        polymorphicArmColumns('ResourceBinding', 'targetModel', target.targetModel),
        (column) => target[column as keyof ResourceBindingTargetColumns],
      );
      return [
        {
          key: separatedKey(
            target.targetModel,
            ...Object.values(where).map((value) => String(value ?? '')),
          ),
          model: target.targetModel,
          where,
        },
      ];
    }),
    (entry) => entry.key,
  );

  if (uniqueTargets.length === 0) return;

  await db.withoutDeleted(async () => {
    for (const { model, where } of uniqueTargets) {
      const exists = await db.delegate(model).findFirst({ where, select: { id: true } });
      if (!exists) {
        throw makeError({ status: 404, message: `Target ${model} not found` });
      }
    }
  });
};

export const validateSingleCardinality = async (
  entries: SingleCardinalityEntry[],
): Promise<void> => {
  if (entries.length === 0) return;

  const byScope = groupBy(entries, (entry) => entry.scopeKey);
  for (const scopeKey of Object.keys(byScope).sort()) {
    const group = byScope[scopeKey];
    const sample = group?.[0];
    if (!group || !sample) continue;
    if (group.length > 1) {
      throw makeError({
        status: 409,
        message: `Binding type '${sample.bindingType}' allows only one active binding per ${sample.targetModel}`,
      });
    }

    const existing = await db.withoutDeleted(() =>
      db.findForUpdate<ResourceBinding>('ResourceBinding', sample.where, { upserting: true }),
    );
    if (existing.some((row) => row.id !== sample.rowId)) {
      throw makeError({
        status: 409,
        message: `Binding type '${sample.bindingType}' already has an active binding on this ${sample.targetModel}`,
      });
    }
  }
};
