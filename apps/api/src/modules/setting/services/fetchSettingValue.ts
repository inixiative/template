/**
 * @atlas
 * @kind service
 * @partOf feature:setting
 * @uses infrastructure:prisma
 */
import {
  db,
  decodeAttributeValue,
  fetchSettingDefinitionForRow,
  polymorphicArmKeys,
} from '@template/db';
import type { SettingResourceModel } from '@template/db/generated/client/enums';

/** The value a resource's setting takes: its row's, else the tree's default. */
export const fetchSettingValue = async (
  resourceModel: SettingResourceModel,
  resource: Record<string, unknown>,
  key: string,
): Promise<unknown> => {
  const locator = {
    resourceModel,
    ...polymorphicArmKeys('Setting', 'resourceModel', resourceModel, resource),
    key,
  };
  const definition = await fetchSettingDefinitionForRow(locator);
  if (!definition) throw new Error(`${resourceModel} has no setting '${key}'`);

  const setting = await db.setting.findFirst({ where: locator });
  if (!setting) return definition.defaultValue;
  return decodeAttributeValue('setting', setting, { definition });
};
