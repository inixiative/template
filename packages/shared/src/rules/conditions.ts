/**
 * @atlas
 * @kind constant
 * @partOf primitive:shared
 * @uses none
 */
import { type Condition, Operator, type Rule } from '@inixiative/json-rules';

type FieldValue = string | number | boolean | null;

export const fieldIs = (field: string, value: FieldValue): Rule => ({
  field,
  operator: Operator.equals,
  value,
});

export const fieldIsNot = (field: string, value: FieldValue): Rule => ({
  field,
  operator: Operator.notEquals,
  value,
});

export const fieldIsOneOf = (field: string, values: readonly FieldValue[]): Rule => ({
  field,
  operator: Operator.in,
  value: [...values],
});

export const fieldIsEmpty = (field: string): Rule => ({
  field,
  operator: Operator.isEmpty,
  value: true,
});

export const fieldIsNotEmpty = (field: string): Rule => ({
  field,
  operator: Operator.notEmpty,
  value: true,
});

export const deleted: Condition = { field: 'deletedAt', operator: Operator.exists };
export const notDeleted: Condition = { field: 'deletedAt', operator: Operator.notExists };

const columnIs =
  (column: string) =>
  (value: FieldValue, at = ''): Rule =>
    fieldIs(`${at}${column}`, value);

const columnIn =
  (column: string) =>
  (values: readonly FieldValue[], at = ''): Rule =>
    fieldIsOneOf(`${at}${column}`, values);

export const statusIs = columnIs('status');
export const statusIn = columnIn('status');
export const typeIs = columnIs('type');
export const typeIn = columnIn('type');
export const kindIs = columnIs('kind');
export const kindIn = columnIn('kind');
export const roleIs = columnIs('role');
export const roleIn = columnIn('role');
export const readAccessIs = columnIs('readAccess');
export const readAccessIn = columnIn('readAccess');
export const operateAccessIs = columnIs('operateAccess');
export const operateAccessIn = columnIn('operateAccess');
