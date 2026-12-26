/**
 * @atlas
 * @kind constructor
 * @constructs dataConfig
 * @partOf primitive:ui
 * @uses none
 */
import type { OrderByItem } from '@template/shared/utils/orderBy';
import { type EnumFilter, fieldsFromOpenApiOperationId } from '@template/ui/lib/fieldsFromOpenApi';

export type ListQueryCapabilities = {
  searchableFields: string[];
  orderableFields: string[];
  defaultOrderBy?: OrderByItem[];
  enumFilters: EnumFilter[];
  canSearch: boolean;
  canOrder: boolean;
};

export type ListQueryCapabilitiesOptions = {
  defaultOrderBy?: OrderByItem[];
  canSearch?: boolean;
  canOrder?: boolean;
};

export const queryCapabilitiesFromOpenApi = (
  operationId: string,
  options?: ListQueryCapabilitiesOptions,
): ListQueryCapabilities => {
  const metadata = fieldsFromOpenApiOperationId(operationId);
  const searchableFields = metadata.searchableFields ?? [];

  return {
    searchableFields,
    orderableFields: metadata.orderableFields ?? [],
    enumFilters: metadata.enumFilters ?? [],
    defaultOrderBy: options?.defaultOrderBy,
    canSearch: options?.canSearch ?? searchableFields.length > 0,
    canOrder: options?.canOrder ?? true,
  };
};
