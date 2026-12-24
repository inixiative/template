import { describe, expect, it } from 'bun:test';
import { createLens, Operator, toPrisma } from '@inixiative/json-rules';
import { prismaMap } from '@template/db/generated/prismaMap';
import { type SettingTree, settingListItemTypes } from '@template/shared/settings';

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

describe('a rule on a list setting', () => {
  it.each([
    ['topics', 'Payroll'],
    ['sizes', 5],
    ['answers', true],
  ])('looks for an item of the type %s holds, which the index answers', (key, item) => {
    const rule = {
      all: [
        { field: 'key', operator: Operator.equals, value: key },
        { field: 'valueJsonArray', operator: Operator.contains, value: item },
      ],
    };
    expect(JSON.stringify(toPrisma(rule, { lens }))).toContain(
      JSON.stringify({ valueJsonArray: { array_contains: [item] } }),
    );
  });

  it('types only the list settings', () => {
    expect(Object.keys(jsonTypes.Setting.valueJsonArray)).toEqual(['topics', 'sizes', 'answers']);
  });
});
