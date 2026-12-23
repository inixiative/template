import { describe, expect, it } from 'bun:test';
import type { IndexEntry } from '@inixiative/field-map';
import {
  ATTRIBUTE_MODELS,
  attributeFieldsByModel,
  attributeModelViolations,
  isAttributeModel,
  validateAttributeModels,
} from '@template/db/lib/attributes';
import type { AttributeModelConfig } from '@template/db/lib/attributes/types';

describe('validateAttributeModels (DMMF 5-column contract + required indexes)', () => {
  it('validates all registered ATTRIBUTE_MODELS against prismaMap', () => {
    expect(attributeModelViolations()).toEqual([]);
    expect(() => validateAttributeModels()).not.toThrow();
  });

  it('derives PascalCase model fields map and checks membership via isAttributeModel()', () => {
    expect(isAttributeModel('setting')).toBe(true);
    expect(isAttributeModel('Setting')).toBe(true);
    expect(isAttributeModel('User')).toBe(false);
    expect(attributeFieldsByModel()).toEqual({
      Setting: ['key', 'valueBoolean', 'valueText', 'valueNumber', 'valueDate', 'valueJson'],
    });
  });

  const settingIndexes: IndexEntry[] = [
    { kind: 'index', fields: ['key', 'valueBoolean'] },
    { kind: 'index', fields: ['key', 'valueText'] },
    { kind: 'index', fields: ['key', 'valueNumber'] },
    { kind: 'index', fields: ['key', 'valueDate'] },
    { kind: 'index', fields: ['valueJson'], type: 'Gin' },
  ];
  const violationsWith = (columnName: string, ...replacements: IndexEntry[]) =>
    attributeModelViolations({
      indexesByModel: {
        Setting: [
          ...settingIndexes.filter(({ fields }) => !fields.includes(columnName)),
          ...replacements,
        ],
      },
    });

  it('names the index each value column is missing', () => {
    expect(attributeModelViolations({ indexesByModel: { Setting: [] } })).toEqual([
      'Setting.valueBoolean: missing index (add @@index([key, valueBoolean]))',
      'Setting.valueText: missing index (add @@index([key, valueText]))',
      'Setting.valueNumber: missing index (add @@index([key, valueNumber]))',
      'Setting.valueDate: missing index (add @@index([key, valueDate]))',
      'Setting.valueJson: missing GIN index (add @@index([valueJson], type: Gin))',
    ]);
    expect(() => validateAttributeModels({ indexesByModel: { Setting: [] } })).toThrow(
      /Setting\.valueJson: missing GIN index/,
    );
  });

  it('accepts a value column indexed alone or right after the locator, and refuses it later in an index', () => {
    expect(violationsWith('valueDate', { kind: 'index', fields: ['valueDate'] })).toEqual([]);
    expect(
      violationsWith('valueDate', { kind: 'index', fields: ['key', 'valueDate', 'createdAt'] }),
    ).toEqual([]);
    expect(
      violationsWith('valueDate', { kind: 'index', fields: ['resourceModel', 'valueDate'] }),
    ).toEqual(['Setting.valueDate: missing index (add @@index([key, valueDate]))']);
  });

  it('does not take the fuzzy search index on valueText for its ordinary one', () => {
    expect(
      violationsWith('valueText', {
        kind: 'index',
        fields: ['valueText'],
        type: 'Gin',
        ops: { valueText: 'gin_trgm_ops' },
      }),
    ).toEqual(['Setting.valueText: missing index (add @@index([key, valueText]))']);
  });

  it('needs a GIN index on valueJson, with any operator class', () => {
    expect(
      violationsWith('valueJson', {
        kind: 'index',
        fields: ['valueJson'],
        type: 'Gin',
        ops: { valueJson: 'jsonb_path_ops' },
      }),
    ).toEqual([]);
    expect(violationsWith('valueJson', { kind: 'index', fields: ['valueJson'] })).toEqual([
      'Setting.valueJson: missing GIN index (add @@index([valueJson], type: Gin))',
    ]);
  });

  it('reports every missing typed column, invalid locator/resource/disabled/valueType field, and missing index on a non-attribute model', () => {
    const broken: Record<string, AttributeModelConfig> = {
      user: {
        ...ATTRIBUTE_MODELS.setting,
        model: 'user' as unknown as 'setting',
        locatorField: 'nonExistentLocator',
        valueTypeField: 'nonExistentValueType',
        resourceModelField: 'nonExistentResourceModel',
        disabledField: 'email',
      } as unknown as AttributeModelConfig,
    };

    const violations = attributeModelViolations({ models: broken });
    expect(violations.some((error) => error.includes('locatorField'))).toBe(true);
    expect(violations.some((error) => error.includes('valueTypeField'))).toBe(true);
    expect(violations.some((error) => error.includes('resourceModelField'))).toBe(true);
    expect(violations.some((error) => error.includes('disabledField'))).toBe(true);
    expect(violations.some((error) => error.includes('valueBoolean'))).toBe(true);
    expect(violations.some((error) => error.includes('valueText'))).toBe(true);
    expect(violations.some((error) => error.includes('valueNumber'))).toBe(true);
    expect(violations.some((error) => error.includes('valueDate'))).toBe(true);
    expect(violations.some((error) => error.includes('valueJson'))).toBe(true);
    expect(() => validateAttributeModels({ models: broken })).toThrow(
      /Invalid ATTRIBUTE_MODELS configuration/,
    );
  });
});
