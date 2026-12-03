/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { describe, expect, test } from 'bun:test';
import { operatorsForFieldKind } from '@template/ui/lib/rules/operatorsForFieldKind';

const raw = [
  'equals',
  'notEquals',
  'lessThan',
  'greaterThan',
  'in',
  'notIn',
  'between',
  'isEmpty',
  'notEmpty',
  'exists',
  'before',
  'after',
  'onOrBefore',
  'onOrAfter',
  'within',
  'between',
  'dayIn',
  'notWithin',
  'notBefore',
  'notAfter',
  'notBetween',
].map((value) => ({ value, label: value }));

describe('operatorsForFieldKind', () => {
  test('offers only the day-precision date operators for DateTime fields', () => {
    expect(operatorsForFieldKind(raw, 'DateTime').map((option) => option.value)).toEqual([
      'between',
      'isEmpty',
      'notEmpty',
      'before',
      'after',
      'onOrBefore',
      'onOrAfter',
      'within',
      'notWithin',
      'notBefore',
      'notAfter',
      'notBetween',
    ]);
  });

  test('keeps a saved rule operator that is otherwise hidden', () => {
    expect(
      operatorsForFieldKind(raw, 'DateTime', 'equals').map((option) => option.value),
    ).toContain('equals');
  });

  test('leaves non-date fields untouched', () => {
    expect(operatorsForFieldKind(raw, 'String')).toBe(raw);
  });
});
