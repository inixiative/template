/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { hashKey, type QueryKey } from '@tanstack/react-query';
import { isPlainObject, omit } from 'es-toolkit';

export type ListRequest = { _id?: string; query?: Record<string, unknown> };

export const listHashOf = (queryKey: QueryKey): string => {
  const [request, ...rest] = queryKey;
  if (!isPlainObject(request)) return hashKey(queryKey);
  const { query = {}, ...list } = request as ListRequest;
  return hashKey([list, omit(query, ['page', 'pageSize']), ...rest]);
};
