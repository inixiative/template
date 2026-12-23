import { describe, expect, it } from 'bun:test';
import { everyValue } from '@template/shared/utils';
import { fieldFilterCapability } from '#/lib/prisma/fieldFilterCapability';
import { enumField, relationField, scalarField } from '#tests/utils/modelFields';

describe('fieldFilterCapability', () => {
  it('models nullable vs required String with mode and field references', () => {
    const nullable = fieldFilterCapability('User', 'image', {
      ...scalarField('String'),
      isRequired: false,
    });
    expect(nullable?.kind).toBe('scalar');
    if (!nullable || nullable.kind === 'json') throw new Error('expected scalar capability');
    expect(nullable.valueType).toBe('string');
    expect(nullable.acceptsMode).toBe(true);
    expect(nullable.bare).toEqual({ operator: 'contains', valueTypes: ['string', 'null'] });
    expect(Object.keys(nullable.operators)).toEqual([
      'contains',
      'startsWith',
      'endsWith',
      'equals',
      'in',
      'notIn',
      'not',
    ]);
    expect(nullable.operators.equals).toEqual({
      valueKind: 'field',
      cardinality: 'one',
      acceptsNull: true,
      acceptsNullElement: false,
      acceptsFieldReference: true,
    });
    expect(nullable.operators.in).toEqual({
      valueKind: 'field',
      cardinality: 'many',
      acceptsNull: false,
      acceptsNullElement: true,
      acceptsFieldReference: false,
    });
    expect(nullable.operators.contains.acceptsNull).toBe(false);
    expect(nullable.operators.contains.acceptsFieldReference).toBe(false);

    const required = fieldFilterCapability('User', 'image', {
      ...scalarField('String'),
      isRequired: true,
    });
    if (!required || required.kind === 'json') throw new Error('expected scalar capability');
    expect(required.bare).toEqual({ operator: 'contains', valueTypes: ['string'] });
    expect(required.operators.equals.acceptsNull).toBe(false);
    expect(required.operators.not.acceptsNull).toBe(false);
    expect(required.operators.in.acceptsNullElement).toBe(false);
  });

  it('models numeric, DateTime, and Boolean scalars', () => {
    for (const numericType of ['Int', 'BigInt', 'Float', 'Decimal'] as const) {
      const cap = fieldFilterCapability('User', 'image', {
        ...scalarField(numericType),
        isRequired: false,
      });
      if (!cap || cap.kind === 'json') throw new Error(`expected ${numericType} capability`);
      expect(cap.valueType).toBe('number');
      expect(cap.acceptsMode).toBe(false);
      expect(cap.bare).toEqual({ operator: 'equals', valueTypes: ['number', 'null'] });
      expect(Object.keys(cap.operators)).toEqual([
        'equals',
        'gt',
        'gte',
        'lt',
        'lte',
        'in',
        'notIn',
        'not',
      ]);
      expect(cap.operators.gt.acceptsFieldReference).toBe(true);
      expect(cap.operators.in.acceptsFieldReference).toBe(false);
    }

    const dateTime = fieldFilterCapability('User', 'image', {
      ...scalarField('DateTime'),
      isRequired: true,
    });
    if (!dateTime || dateTime.kind === 'json') throw new Error('expected DateTime capability');
    expect(dateTime.valueType).toBe('string');
    expect(dateTime.bare).toEqual({ operator: 'equals', valueTypes: ['string'] });
    expect(Object.keys(dateTime.operators)).toEqual(['equals', 'gt', 'gte', 'lt', 'lte', 'not']);

    const bool = fieldFilterCapability('User', 'image', {
      ...scalarField('Boolean'),
      isRequired: false,
    });
    if (!bool || bool.kind === 'json') throw new Error('expected Boolean capability');
    expect(bool.valueType).toBe('boolean');
    expect(Object.keys(bool.operators)).toEqual(['equals', 'not']);
    expect(bool.operators.equals.acceptsNull).toBe(true);
    expect(bool.operators.equals.acceptsFieldReference).toBe(true);
  });

  it('models scalar and enum lists with Prisma list operators and no field references', () => {
    const stringList = fieldFilterCapability('User', 'image', {
      ...scalarField('String'),
      isList: true,
    });
    if (!stringList || stringList.kind === 'json') throw new Error('expected list capability');
    expect(stringList.acceptsMode).toBe(false);
    expect(stringList.bare).toEqual({ operator: 'has', valueTypes: ['string', 'null'] });
    expect(Object.keys(stringList.operators)).toEqual([
      'equals',
      'has',
      'hasEvery',
      'hasSome',
      'isEmpty',
    ]);
    expect(stringList.operators.isEmpty.valueKind).toBe('boolean');
    expect(everyValue(stringList.operators, (op) => !op.acceptsFieldReference)).toBe(true);

    const enumList = fieldFilterCapability('User', 'image', {
      ...enumField('CommunicationKind', ['platform', 'activity']),
      isList: true,
    });
    if (!enumList || enumList.kind === 'json') throw new Error('expected enum list capability');
    expect(enumList.kind).toBe('enum');
    expect(enumList.enumValues).toEqual(['platform', 'activity']);
    expect(enumList.bare).toEqual({ operator: 'has', valueTypes: ['enum', 'null'] });
  });

  it('models scalar enums, Json, and returns undefined for relations, Json[], and Bytes', () => {
    const requiredEnum = fieldFilterCapability('User', 'image', {
      ...enumField('Role', ['admin', 'member']),
      isRequired: true,
    });
    if (!requiredEnum || requiredEnum.kind === 'json') throw new Error('expected enum capability');
    expect(requiredEnum.enumValues).toEqual(['admin', 'member']);
    expect(Object.keys(requiredEnum.operators)).toEqual(['equals', 'in', 'notIn', 'not']);
    expect(requiredEnum.operators.equals.acceptsNull).toBe(false);
    expect(requiredEnum.operators.in.acceptsNullElement).toBe(false);

    const jsonCap = fieldFilterCapability('User', 'image', {
      ...scalarField('Json'),
      isRequired: true,
    });
    expect(jsonCap?.kind).toBe('json');
    if (jsonCap?.kind !== 'json') throw new Error('expected json capability');
    expect(jsonCap.bare).toEqual({ operator: 'equals', valueTypes: ['boolean', 'null'] });
    expect(jsonCap.operators.equals).toBe('json');
    expect(jsonCap.operators.string_contains).toBe('string');
    expect(
      fieldFilterCapability('User', 'image', { ...scalarField('Json'), isList: true }),
    ).toBeUndefined();
    expect(fieldFilterCapability('User', 'image', scalarField('Bytes'))).toBeUndefined();
    expect(fieldFilterCapability('User', 'image', relationField('User'))).toBeUndefined();
  });
  it('adds fuzzy to a trigram-indexed String column only', () => {
    const indexed = fieldFilterCapability('User', 'name', scalarField('String'));
    if (!indexed || indexed.kind === 'json') throw new Error('expected scalar capability');
    expect(Object.keys(indexed.operators)).toEqual([
      'contains',
      'startsWith',
      'endsWith',
      'equals',
      'in',
      'notIn',
      'not',
      'fuzzy',
    ]);
    expect(indexed.operators.fuzzy).toEqual({
      valueKind: 'fuzzyTerm',
      cardinality: 'one',
      acceptsNull: false,
      acceptsNullElement: false,
      acceptsFieldReference: false,
    });

    const operatorNames = (capability: ReturnType<typeof fieldFilterCapability>) =>
      capability && capability.kind !== 'json' ? Object.keys(capability.operators) : [];
    expect(
      operatorNames(fieldFilterCapability('User', 'image', scalarField('String'))),
    ).not.toContain('fuzzy');
    expect(
      operatorNames(
        fieldFilterCapability('User', 'name', { ...scalarField('String'), isList: true }),
      ),
    ).not.toContain('fuzzy');
    expect(operatorNames(fieldFilterCapability('User', 'name', scalarField('Int')))).not.toContain(
      'fuzzy',
    );
  });
});
