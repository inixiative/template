import { describe, expect, it } from 'bun:test';
import {
  type Condition,
  createLens,
  Operator,
  toPrisma,
  validateRuleInLens,
} from '@inixiative/json-rules';
import { prismaMap } from '@template/db/generated/prismaMap';
import { lensFor } from '@template/db/lens/lensFor';
import { type SettingTree, settingListItemTypes } from '@template/shared/settings';
import { SETTING_TREES } from '@template/shared/settings/trees';

const tree: SettingTree = {
  __read: 'read',
  __manage: 'manage',
  topics: { valueType: 'text[]', defaultValue: [], label: 'Topics', description: 'Topics.' },
  sizes: { valueType: 'number[]', defaultValue: [], label: 'Sizes', description: 'Sizes.' },
  answers: { valueType: 'boolean[]', defaultValue: [], label: 'Answers', description: 'Answers.' },
  name: { valueType: 'text', defaultValue: '', label: 'Name', description: 'Name.' },
};

const jsonTypes = { Setting: { valueJsonArray: settingListItemTypes([tree]) } };
const lens = createLens({
  maps: { db: { ...prismaMap, jsonTypes } },
  mapName: 'db',
  model: 'Setting',
});

const ruleOn = (key: string, item: string | number | boolean): Condition => ({
  all: [
    { field: 'key', operator: Operator.equals, value: key },
    { field: 'valueJsonArray', operator: Operator.contains, value: item },
  ],
});

describe('a rule on a list setting', () => {
  it.each([
    ['topics', 'Payroll', 5],
    ['sizes', 5, 'Payroll'],
    ['answers', true, 'true'],
  ])('on %s, looks for an item of the type it holds and refuses another', (key, item, other) => {
    expect(JSON.stringify(toPrisma(ruleOn(key, item), { lens }))).toContain(
      JSON.stringify({ valueJsonArray: { array_contains: [item] } }),
    );
    expect(validateRuleInLens(ruleOn(key, item), lens).ok).toBe(true);
    expect(validateRuleInLens(ruleOn(key, other), lens).ok).toBe(false);
  });

  it('types only the list settings', () => {
    expect(Object.keys(jsonTypes.Setting.valueJsonArray)).toEqual(['topics', 'sizes', 'answers']);
  });

  it('lensFor knows them from the setting trees', () => {
    expect(lensFor('Setting').maps.prisma?.jsonTypes).toEqual({
      Setting: { valueJsonArray: settingListItemTypes(Object.values(SETTING_TREES)) },
    });
  });
});
