import { expect, test } from 'bun:test';
import { DbAction } from '@template/db';
import { tenantRulesChanged } from '#/hooks/shared/tenantRulesChanged';

const owner = { id: 'owner', deletedAt: null, tenantPermissionRules: { read: true } };
const deleted = { ...owner, deletedAt: new Date() };
const empty = { ...owner, tenantPermissionRules: null };

test('the shared tenant list contains only active rule-bearing owners', () => {
  expect(tenantRulesChanged(DbAction.create, { result: owner })).toBe(true);
  expect(tenantRulesChanged(DbAction.create, { result: empty })).toBe(false);
  expect(tenantRulesChanged(DbAction.create, { result: deleted })).toBe(false);
  expect(tenantRulesChanged(DbAction.delete, { previous: owner, result: owner })).toBe(true);
  expect(tenantRulesChanged(DbAction.deleteMany, { previous: owner })).toBe(true);
  expect(tenantRulesChanged(DbAction.delete, { previous: empty })).toBe(false);
  expect(tenantRulesChanged(DbAction.update, { previous: owner, result: deleted })).toBe(true);
  expect(tenantRulesChanged(DbAction.update, { previous: deleted, result: owner })).toBe(true);
});

test('only a change to the owner or its visible rules invalidates the list', () => {
  for (const result of [
    empty,
    { ...owner, id: 'other' },
    { ...owner, tenantPermissionRules: {} },
    { id: owner.id },
  ])
    expect(tenantRulesChanged(DbAction.updateManyAndReturn, { previous: owner, result })).toBe(
      true,
    );
  const renamed = { ...owner, name: 'Renamed', tenantPermissionRules: { read: true } };
  expect(tenantRulesChanged(DbAction.update, { previous: owner, result: renamed })).toBe(false);
});
