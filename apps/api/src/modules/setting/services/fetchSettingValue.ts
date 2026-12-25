/**
 * @atlas
 * @kind service
 * @partOf feature:setting
 * @uses infrastructure:prisma
 */
import { db, decodeAttributeValue, polymorphicArmKeys } from '@template/db';
import type { SettingResourceModel } from '@template/db/generated/client/enums';
import { SETTING_TREES, settingAt } from '@template/shared/settings';

/** The value a resource's setting takes: its row's, else the tree's default. */
export const fetchSettingValue = async (
  resourceModel: SettingResourceModel,
  resource: Record<string, unknown>,
  key: string,
): Promise<unknown> => {
  const definition = settingAt(SETTING_TREES[resourceModel], key, 'every');
  if (!definition) throw new Error(`${resourceModel} has no setting '${key}'`);

  const setting = await db.setting.findFirst({
    where: {
      resourceModel,
      ...polymorphicArmKeys('Setting', 'resourceModel', resourceModel, resource),
      key,
    },
  });
  if (!setting) return definition.defaultValue;
  return decodeAttributeValue('setting', setting, { definition });
};
