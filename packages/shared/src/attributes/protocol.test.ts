import { describe, expect, it } from 'bun:test';
import { FieldKind, Operator } from '@inixiative/json-rules';
import {
  ATTRIBUTE_FIELD_KIND_BY_VALUE_TYPE,
  ATTRIBUTE_LIST_VALUE_TYPES,
  ATTRIBUTE_VALUE_TYPES,
  AttributeValidationError,
  attributeColumnForValueType,
  attributeValueTypeForColumn,
  canonicalList,
  decodeAttributeColumnValue,
  encodeAttributeValue,
  isAttributeList,
  parseAttributeValue,
  populatedAttributeColumns,
  validateAttributeTypedColumns,
  validateAttributeValue,
} from '@template/shared/attributes';
import { difference } from 'es-toolkit';

const captureValidationError = (fn: () => unknown): AttributeValidationError => {
  let caught: unknown;
  try {
    fn();
  } catch (err) {
    caught = err;
  }
  expect(caught).toBeInstanceOf(AttributeValidationError);
  return caught as AttributeValidationError;
};

describe('attribute protocol', () => {
  it('maps each AttributeValueType to one of the 6 standard typed columns and json-rules FieldKind', () => {
    expect(attributeColumnForValueType('boolean')).toBe('valueBoolean');
    expect(attributeColumnForValueType('text')).toBe('valueText');
    expect(attributeColumnForValueType('number')).toBe('valueNumber');
    expect(attributeColumnForValueType('date')).toBe('valueDate');
    expect(attributeColumnForValueType('json')).toBe('valueJson');
    for (const valueType of ATTRIBUTE_LIST_VALUE_TYPES) {
      expect(attributeColumnForValueType(valueType)).toBe('valueJsonArray');
    }
    for (const valueType of difference(ATTRIBUTE_VALUE_TYPES, ATTRIBUTE_LIST_VALUE_TYPES)) {
      const column = attributeColumnForValueType(valueType);
      expect(attributeValueTypeForColumn(column, 'any')).toBe(valueType);
    }
    expect(attributeValueTypeForColumn('valueJsonArray', ['a'])).toBe('text[]');
    expect(attributeValueTypeForColumn('valueJsonArray', [1, 2.5])).toBe('number[]');
    expect(attributeValueTypeForColumn('valueJsonArray', [true])).toBe('boolean[]');

    expect(ATTRIBUTE_FIELD_KIND_BY_VALUE_TYPE).toEqual({
      boolean: FieldKind.Boolean,
      text: FieldKind.String,
      number: FieldKind.Float,
      date: FieldKind.DateTime,
      json: FieldKind.Json,
      'text[]': FieldKind.Json,
      'number[]': FieldKind.Json,
      'boolean[]': FieldKind.Json,
    });

    expect(parseAttributeValue('number', 42)).toBe(42);
    expect(() => parseAttributeValue('number', Number.NaN)).toThrow(AttributeValidationError);
    expect(parseAttributeValue('text[]', ['b', 'a', 'b'])).toEqual(['a', 'b']);
    expect(parseAttributeValue('number[]', [10, 2, 10])).toEqual([2, 10]);
    expect(parseAttributeValue('boolean[]', [true, false, true])).toEqual([false, true]);
  });

  it('deduplicates and canonically sorts a list for set-equality stability', () => {
    expect(canonicalList(['c', 'a', 'c'])).toEqual(canonicalList(['a', 'c']));
    expect(canonicalList([])).toEqual([]);
  });

  it('tells a list of one type from another, and from a mixed one', () => {
    expect(isAttributeList('text[]', ['a', 'b'])).toBe(true);
    expect(isAttributeList('number[]', ['1'])).toBe(false);
    expect(isAttributeList('number[]', [Number.NaN])).toBe(false);
    for (const valueType of ATTRIBUTE_LIST_VALUE_TYPES) {
      expect(isAttributeList(valueType, [])).toBe(true);
      expect(isAttributeList(valueType, ['a', 1, true])).toBe(false);
      expect(isAttributeList(valueType, [null])).toBe(false);
      expect(isAttributeList(valueType, 'a')).toBe(false);
    }
  });

  it('encodes and decodes every valueType with all sibling columns cleared to null', () => {
    const boolCols = encodeAttributeValue('boolean', true);
    expect(boolCols).toEqual({
      valueBoolean: true,
      valueText: null,
      valueNumber: null,
      valueDate: null,
      valueJson: null,
      valueJsonArray: null,
    });
    expect(decodeAttributeColumnValue('boolean', boolCols)).toBe(true);

    const textCols = encodeAttributeValue('text', 'UTC');
    expect(textCols.valueText).toBe('UTC');
    expect(populatedAttributeColumns(textCols)).toEqual(['valueText']);
    expect(decodeAttributeColumnValue('text', textCols)).toBe('UTC');

    const numCols = encodeAttributeValue('number', 42.5);
    expect(numCols.valueNumber).toBe(42.5);
    expect(populatedAttributeColumns(numCols)).toEqual(['valueNumber']);
    expect(decodeAttributeColumnValue('number', numCols)).toBe(42.5);

    const iso = '2026-12-01T12:00:00.000Z';
    const dateCols = encodeAttributeValue('date', iso);
    expect(dateCols.valueDate).toBeInstanceOf(Date);
    expect(dateCols.valueDate?.toISOString()).toBe(iso);
    expect(populatedAttributeColumns(dateCols)).toEqual(['valueDate']);
    expect((decodeAttributeColumnValue('date', dateCols) as Date).toISOString()).toBe(iso);

    const jsonCols = encodeAttributeValue('json', { enabled: true, startHour: 22 });
    expect(jsonCols.valueJson).toEqual({ enabled: true, startHour: 22 });
    expect(decodeAttributeColumnValue('json', jsonCols)).toEqual({ enabled: true, startHour: 22 });

    const listCols = encodeAttributeValue('text[]', ['security', 'inquiries', 'security']);
    expect(listCols.valueJson).toBeNull();
    expect(listCols.valueJsonArray).toEqual(['inquiries', 'security']);
    expect(decodeAttributeColumnValue('text[]', listCols)).toEqual(['inquiries', 'security']);
    expect(decodeAttributeColumnValue('number[]', listCols)).toBeNull();
  });

  it('rejects wrong JS types in encodeAttributeValue', () => {
    expect(() => encodeAttributeValue('boolean', 'true')).toThrow(AttributeValidationError);
    expect(() => encodeAttributeValue('text', 123)).toThrow(AttributeValidationError);
    expect(() => encodeAttributeValue('number', Number.NaN)).toThrow(AttributeValidationError);
    expect(() => encodeAttributeValue('number', Number.POSITIVE_INFINITY)).toThrow(
      AttributeValidationError,
    );
    expect(() => encodeAttributeValue('date', 'not-a-date')).toThrow(AttributeValidationError);
    expect(() => encodeAttributeValue('date', new Date('invalid'))).toThrow(
      AttributeValidationError,
    );
    expect(() => encodeAttributeValue('json', null)).toThrow(AttributeValidationError);
    expect(() => encodeAttributeValue('text[]', ['ok', 42])).toThrow(AttributeValidationError);
    expect(() => encodeAttributeValue('number[]', ['42'])).toThrow(AttributeValidationError);
  });

  it('collects every issue when multiple columns are populated or the target column is missing', () => {
    const err = captureValidationError(() =>
      validateAttributeTypedColumns('boolean', {
        valueText: 'oops',
        valueNumber: 5,
        valueDate: new Date('2026-01-01T00:00:00.000Z'),
      }),
    );
    expect(err.issues.map((i) => i.code)).toEqual([
      'unexpected_attribute_column',
      'unexpected_attribute_column',
      'unexpected_attribute_column',
      'missing_attribute_value',
    ]);
  });

  it('checks the type, AND options when there are options, AND conditions when there are conditions', () => {
    const topics = {
      options: ['inquiries', 'security', 'billing'].map((value) => ({ value, label: value })),
    };
    expect(
      validateAttributeTypedColumns(
        'text[]',
        { valueJsonArray: ['security', 'inquiries', 'security'] },
        topics,
      ),
    ).toEqual(['inquiries', 'security']);
    expect(
      captureValidationError(() => validateAttributeValue('text[]', ['unknown-topic'], topics))
        .issues[0]?.code,
    ).toBe('not_an_option');

    const atMostHundred = {
      conditions: {
        field: 'value',
        operator: Operator.lessThanEquals,
        value: 100,
        error: 'At most 100',
      },
    } as const;
    const tooMany = captureValidationError(() =>
      validateAttributeTypedColumns('number', { valueNumber: 500 }, atMostHundred),
    );
    expect(tooMany.issues[0]).toMatchObject({ code: 'condition_failed' });
    expect(tooMany.issues[0]?.message).toContain('At most 100');
    expect(validateAttributeTypedColumns('number', { valueNumber: 25 }, atMostHundred)).toBe(25);

    expect(() =>
      validateAttributeValue('text', 'en', {
        options: [{ value: 'en', label: 'English' }],
        ...atMostHundred,
      }),
    ).toThrow(AttributeValidationError);

    const isoDate = validateAttributeValue('date', '2026-12-01T12:00:00.000Z');
    expect(isoDate).toBeInstanceOf(Date);
    expect((isoDate as Date).toISOString()).toBe('2026-12-01T12:00:00.000Z');
  });
});
