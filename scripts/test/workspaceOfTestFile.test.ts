import { describe, expect, test } from 'bun:test';
import { workspaceOfTestFile } from './workspaceOfTestFile';

const REPO = '/repo/template';

describe('workspaceOfTestFile', () => {
  test('maps absolute app test paths to their app workspace', () => {
    expect(workspaceOfTestFile(`${REPO}/apps/api/src/modules/user/user.test.ts`, REPO)).toBe(
      'apps/api',
    );
    expect(workspaceOfTestFile(`${REPO}/apps/web/app/routes/index.spec.tsx`, REPO)).toBe(
      'apps/web',
    );
    expect(workspaceOfTestFile(`${REPO}/apps/admin/src/login_test.ts`, REPO)).toBe('apps/admin');
  });

  test('maps packages/ui to packages/ui and other packages to apps/api', () => {
    expect(workspaceOfTestFile(`${REPO}/packages/ui/src/lib/makeDataConfig.test.ts`, REPO)).toBe(
      'packages/ui',
    );
    expect(
      workspaceOfTestFile(`${REPO}/packages/db/src/registries/ancestorOwnerColumns.test.ts`, REPO),
    ).toBe('apps/api');
    expect(workspaceOfTestFile(`${REPO}/packages/permissions/src/rebac/schema.test.js`, REPO)).toBe(
      'apps/api',
    );
    expect(workspaceOfTestFile(`${REPO}/packages/shared/src/utils/foo.test.mts`, REPO)).toBe(
      'apps/api',
    );
  });

  test('returns null for root-level tests outside apps/ and packages/', () => {
    expect(workspaceOfTestFile(`${REPO}/tests/frontend/navContract.test.ts`, REPO)).toBeNull();
    expect(
      workspaceOfTestFile(`${REPO}/scripts/test/workspaceOfTestFile.test.ts`, REPO),
    ).toBeNull();
    expect(
      workspaceOfTestFile(`${REPO}/scripts/lint/tests/testCleanupRules.test.ts`, REPO),
    ).toBeNull();
    expect(
      workspaceOfTestFile(`${REPO}/.claude/hooks/tests/bashMainCheckoutGuard.test.ts`, REPO),
    ).toBeNull();
    expect(workspaceOfTestFile(`${REPO}/init/tasks/telemetrySettings.test.ts`, REPO)).toBeNull();
  });

  test('returns null for paths outside cwd and normalises Windows separators', () => {
    expect(workspaceOfTestFile('/other/apps/api/src/foo.test.ts', REPO)).toBeNull();
    expect(workspaceOfTestFile('apps\\api\\src\\foo.test.ts', REPO)).toBe('apps/api');
  });
});
