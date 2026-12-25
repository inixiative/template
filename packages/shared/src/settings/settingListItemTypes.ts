/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { ATTRIBUTE_LIST_ITEM_KIND, isAttributeListValueType } from '@template/shared/attributes';
import { settingsIn } from '@template/shared/settings/settingsIn';
import type { SettingTree } from '@template/shared/settings/types';
import { keyBy, mapValues } from 'es-toolkit';

/** What each list setting's items are, by key, as json-rules reads a column tagged `typeBy: key`. */
export const settingListItemTypes = (trees: readonly SettingTree[]) => {
  const lists = trees
    .flatMap((tree) => settingsIn(tree, 'every'))
    .flatMap(({ key, valueType }) =>
      isAttributeListValueType(valueType) ? [{ key, valueType }] : [],
    );
  return mapValues(
    keyBy(lists, ({ key }) => key),
    ({ valueType }) => ATTRIBUTE_LIST_ITEM_KIND[valueType],
  );
};
