import {
  ancestorOwnerKeyArms,
  DbAction,
  HookTiming,
  injectAncestorOwnerKeys,
  type ModelName,
  PolymorphismRegistry,
  registerDbHook,
  toModelName,
} from '@template/db';
import { castArray } from '@template/shared/utils/castArray';

type Row = Record<string, unknown>;

const modelsWithAncestorOwnerKeys: ModelName[] = Object.entries(PolymorphismRegistry)
  .filter(([, config]) => config.axes.some((axis) => ancestorOwnerKeyArms(axis).length > 0))
  .map(([model]) => toModelName(model));

export const registerAncestorOwnerKeysHook = () => {
  registerDbHook(
    'falsePolymorphism:ancestorOwnerKeys',
    modelsWithAncestorOwnerKeys,
    HookTiming.before,
    [DbAction.create, DbAction.createManyAndReturn],
    async ({ model, args }) => {
      for (const row of castArray((args as { data: Row | Row[] }).data) as Row[])
        await injectAncestorOwnerKeys(model, row);
    },
  );

  registerDbHook(
    'falsePolymorphism:ancestorOwnerKeys:upsert',
    modelsWithAncestorOwnerKeys,
    HookTiming.before,
    [DbAction.upsert],
    async ({ model, args }) => {
      const { create } = args as { create?: Row };
      if (create) await injectAncestorOwnerKeys(model, create);
    },
  );
};
