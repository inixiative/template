/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { FilterSourceEntry } from '@template/sdk';
import { formatEnumLabel, type SelectOption } from '@template/ui/lib/enumOptions';
import type { ListQueryCapabilities } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { uniqBy } from 'es-toolkit';

export const enumFilterSelectOptions = (
  capabilities: Pick<ListQueryCapabilities, 'enumFilters'>,
  field: string,
  allLabel?: string,
): SelectOption<string>[] => {
  const values = capabilities.enumFilters.find((filter) => filter.field === field)?.values ?? [];
  const items = values.map((value) => ({ value, label: formatEnumLabel(value) }));
  return allLabel ? [{ value: '', label: allLabel }, ...items] : items;
};

export const sourceFilterSelectOptions = (
  sources: readonly FilterSourceEntry[] | undefined,
  field: string,
  allLabel?: string,
): SelectOption<string>[] => {
  const source = sources?.find((entry) => entry.key === field);
  const items = uniqBy(
    (source?.options ?? []).map((option) => ({
      value: option.value,
      label: option.label ?? option.value,
    })),
    ({ value }) => value,
  );
  return allLabel ? [{ value: '', label: allLabel }, ...items] : items;
};
