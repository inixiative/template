/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { readOwnPath } from '@inixiative/json-rules';

export const readPath = (value: unknown, path: string): unknown =>
  path ? readOwnPath(value, path) : undefined;
