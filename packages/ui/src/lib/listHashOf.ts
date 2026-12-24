/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses none
 */
import { hashKey, type QueryKey } from '@tanstack/react-query';
import { omit } from 'es-toolkit';

type ListRequest = { query?: Record<string, unknown> };

export const listHashOf = ([request, ...rest]: QueryKey): string => {
  const { query = {}, ...list } = request as ListRequest;
  return hashKey([list, omit(query, ['page', 'pageSize']), ...rest]);
};
