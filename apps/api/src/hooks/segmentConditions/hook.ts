import { DbAction, db, HookTiming, isCleared, registerDbHook } from '@template/db';
import type { Segment } from '@template/db/generated/client/client';
import { castArray } from '@template/shared/utils/castArray';
import { makeError } from '#/lib/errors';
import { validateSegmentConditions } from '#/modules/segment/validations/validateSegmentConditions';
import { validateSegmentReferences } from '#/modules/segment/validations/validateSegmentReferences';

type SegmentRow = Partial<Omit<Segment, 'conditions'>> & { conditions?: unknown };

const validateRow = async (row: SegmentRow, previous?: Segment): Promise<void> => {
  if (row.conditions === undefined && previous) return;
  if (isCleared(row.conditions))
    throw makeError({ status: 422, message: 'a segment requires conditions' });

  const owner = previous ?? (row as Segment);
  const conditions = validateSegmentConditions(row.conditions, owner.ownerModel, {
    selfId: previous?.id,
  });
  row.conditions = conditions;
  await validateSegmentReferences(owner, conditions, previous);
};

export const registerSegmentConditionsHook = () => {
  registerDbHook(
    'segmentConditions:create',
    'Segment',
    HookTiming.before,
    [DbAction.create, DbAction.createManyAndReturn],
    async ({ args }) => {
      for (const row of castArray(args.data) as SegmentRow[]) await validateRow(row);
    },
  );

  registerDbHook(
    'segmentConditions:update',
    'Segment',
    HookTiming.before,
    [DbAction.update, DbAction.updateManyAndReturn],
    async ({ args, previous }) => {
      const [row] = castArray(args.data) as SegmentRow[];
      if (!row || row.conditions === undefined) return;
      const befores = previous
        ? castArray(previous)
        : await db.segment.findMany({ where: args.where });
      for (const before of befores) await validateRow(row, before);
    },
  );

  registerDbHook(
    'segmentConditions:upsert',
    'Segment',
    HookTiming.before,
    [DbAction.upsert],
    async ({ args, previous }) => {
      if (args.create) await validateRow(args.create as SegmentRow);
      if (args.update) {
        const before = previous ?? (await db.segment.findMany({ where: args.where }))[0];
        if (before) await validateRow(args.update as SegmentRow, before);
      }
    },
  );
};
