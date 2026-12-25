/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { identity, keyBy, mapValues } from 'es-toolkit';

export const recordFromKeys = <Key extends string, Value>(
  keys: readonly Key[],
  valueFor: (key: Key) => Value,
): Record<Key, Value> => mapValues(keyBy(keys, identity), valueFor);
