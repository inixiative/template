import { expect, test } from 'bun:test';
import { DbAction } from '@template/db';
import { isTenantPermissionRulesChange } from '#/hooks/shared/isTenantPermissionRulesChange';

const owner = { id: 'owner', deletedAt: null, tenantPermissionRules: { read: true } };
const deleted = { ...owner, deletedAt: new Date() };
const empty = { ...owner, tenantPermissionRules: null };

test('the shared tenant list contains only rule-bearing owners that have not been deleted', () => {
  expect(isTenantPermissionRulesChange(DbAction.create, { result: owner })).toBe(true);
  expect(isTenantPermissionRulesChange(DbAction.create, { result: empty })).toBe(false);
  expect(isTenantPermissionRulesChange(DbAction.create, { result: deleted })).toBe(false);
  expect(isTenantPermissionRulesChange(DbAction.delete, { previous: owner, result: owner })).toBe(
    true,
  );
  expect(isTenantPermissionRulesChange(DbAction.deleteMany, { previous: owner })).toBe(true);
  expect(isTenantPermissionRulesChange(DbAction.delete, { previous: empty })).toBe(false);
  expect(isTenantPermissionRulesChange(DbAction.update, { previous: owner, result: deleted })).toBe(
    true,
  );
  expect(isTenantPermissionRulesChange(DbAction.update, { previous: deleted, result: owner })).toBe(
    true,
  );
});

test('only a change to the owner or its visible rules invalidates the list', () => {
  for (const result of [
    empty,
    { ...owner, id: 'other' },
    { ...owner, tenantPermissionRules: {} },
    { id: owner.id },
  ])
    expect(
      isTenantPermissionRulesChange(DbAction.updateManyAndReturn, { previous: owner, result }),
    ).toBe(true);
  const renamed = { ...owner, name: 'Renamed', tenantPermissionRules: { read: true } };
  expect(isTenantPermissionRulesChange(DbAction.update, { previous: owner, result: renamed })).toBe(
    false,
  );
});
