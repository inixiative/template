/**
 * @atlas
 * @kind utils
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import type { SourceValues } from '@template/sdk';
import { formatEnumLabel, type SelectOption } from '@template/ui/lib/enumOptions';
import type { ListQueryCapabilities } from '@template/ui/lib/queryCapabilitiesFromOpenApi';
import { uniqBy } from 'es-toolkit';

export type ListFilterField = {
  field: string;
  label: string;
  allLabel: string;
  labels?: Partial<Record<string, string>>;
};

const RELATION_QUANTIFIERS = new Set(['some', 'every', 'none']);

const stripRelationQuantifiers = (field: string): string =>
  field
    .split('.')
    .filter((segment) => !RELATION_QUANTIFIERS.has(segment))
    .join('.');

const sourceFieldPath = (source: Pick<SourceValues, 'path' | 'field'>): string => {
  const dot = source.path.indexOf('.');
  const relationPath = dot === -1 ? '' : source.path.slice(dot + 1);
  return relationPath ? `${relationPath}.${source.field}` : source.field;
};

export const isEnumFilterField = (
  capabilities: Pick<ListQueryCapabilities, 'enumFilters'> | undefined,
  field: string,
): boolean => {
  const normalized = stripRelationQuantifiers(field);
  return capabilities?.enumFilters.some((filter) => filter.field === normalized) ?? false;
};

export const enumFilterSelectOptions = (
  capabilities: Pick<ListQueryCapabilities, 'enumFilters'> | undefined,
  field: string,
  allLabel?: string,
  labels?: Partial<Record<string, string>>,
): SelectOption<string>[] => {
  const normalized = stripRelationQuantifiers(field);
  const values =
    capabilities?.enumFilters.find((filter) => filter.field === normalized)?.values ?? [];
  const items = values.map((value) => ({
    value,
    label: labels?.[value] ?? formatEnumLabel(value),
  }));
  return allLabel ? [{ value: '', label: allLabel }, ...items] : items;
};

export const sourceFilterSelectOptions = (
  sources: readonly SourceValues[] | undefined,
  field: string,
  allLabel?: string,
): SelectOption<string>[] => {
  const normalized = stripRelationQuantifiers(field);
  const source = sources?.find((entry) => sourceFieldPath(entry) === normalized);
  const items = uniqBy(
    (source?.options ?? []).map((option) => ({
      value: option.value,
      label: option.label ?? option.value,
    })),
    ({ value }) => value,
  );
  return allLabel ? [{ value: '', label: allLabel }, ...items] : items;
};
