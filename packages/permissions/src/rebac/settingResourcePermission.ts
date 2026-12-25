/**
 * @atlas
 * @kind constructor
 * @constructs settingResourcePermissionFromTrees
 * @partOf primitive:authz
 * @uses none
 */
import { Operator } from '@inixiative/json-rules';
import type { ActionRule, ResourcePermission } from '@template/permissions/rebac/types';
import {
  SETTING_RESOURCE_MODELS,
  SETTING_TREES,
  type SettingDefinition,
  type SettingPermissionAction,
  type SettingResourceModelName,
  type SettingTrees,
  settingsIn,
} from '@template/shared/settings';
import { mapGroups } from '@template/shared/utils/mapGroups';
import { uniqBy } from 'es-toolkit';

const isKey = (key: string): ActionRule => ({
  rule: { field: 'key', operator: Operator.equals, value: key },
});

const isResourceModel = (model: SettingResourceModelName): ActionRule => ({
  rule: { field: 'resourceModel', operator: Operator.equals, value: model },
});

/** Rule granting `action` on `resource${model}`, gated on `resourceModel === model`. */
export const settingResourceModelRule = (
  model: SettingResourceModelName,
  action: SettingPermissionAction,
): ActionRule => ({
  all: [isResourceModel(model), { rel: `resource${model}`, action }],
});

type SettingOfModel = { model: SettingResourceModelName; definition: SettingDefinition };

const perKey = (
  settingsOfModels: readonly SettingOfModel[],
  actionOf: (definition: SettingDefinition) => SettingPermissionAction,
): ActionRule => ({
  any: mapGroups(
    settingsOfModels,
    ({ definition }) => definition.key,
    (held, key) => ({
      all: [
        isKey(key),
        {
          any: held.map(({ model, definition }) =>
            settingResourceModelRule(model, actionOf(definition)),
          ),
        },
      ],
    }),
  ),
});

export const settingResourcePermissionFromTrees = (trees: SettingTrees): ResourcePermission => {
  const settingsOfModels = SETTING_RESOURCE_MODELS.flatMap((model) =>
    uniqBy(settingsIn(trees[model], 'every'), (item) => item.key).map((definition) => ({
      model,
      definition,
    })),
  );
  return {
    actions: {
      manage: perKey(settingsOfModels, (definition) => definition.manage),
      read: { any: ['manage', perKey(settingsOfModels, (definition) => definition.read)] },
    },
  };
};

export const settingResourcePermission = settingResourcePermissionFromTrees(SETTING_TREES);
