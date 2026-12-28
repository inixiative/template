import {
  ancestorOwnerColumnArms,
  DbAction,
  HookTiming,
  injectAncestorOwnerColumns,
  type ModelName,
  PolymorphismRegistry,
  registerDbHook,
  toModelName,
} from '@template/db';
import { castArray } from '@template/shared/utils/castArray';

type Row = Record<string, unknown>;

const modelsWithAncestorOwnerColumns: ModelName[] = Object.entries(PolymorphismRegistry)
  .filter(([, config]) => config.axes.some((axis) => ancestorOwnerColumnArms(axis).length > 0))
  .map(([model]) => toModelName(model));

export const registerAncestorOwnerColumnsHook = () => {
  registerDbHook(
    'falsePolymorphism:ancestorOwnerColumns',
    modelsWithAncestorOwnerColumns,
    HookTiming.before,
    [DbAction.create, DbAction.createManyAndReturn],
    async ({ model, args }) => {
      for (const row of castArray((args as { data: Row | Row[] }).data) as Row[])
        await injectAncestorOwnerColumns(model, row);
    },
  );

  registerDbHook(
    'falsePolymorphism:ancestorOwnerColumns:upsert',
    modelsWithAncestorOwnerColumns,
    HookTiming.before,
    [DbAction.upsert],
    async ({ model, args }) => {
      const { create } = args as { create?: Row };
      if (create) await injectAncestorOwnerColumns(model, create);
    },
  );
};
