import { relative, resolve } from 'node:path';

/**
 * Maps a test file path to the workspace whose bunfig should run it, or `null`
 * when the file lives outside `apps/` and `packages/` (root-level tests that
 * fall through and run directly).
 */
export const workspaceOfTestFile = (file: string, cwd: string): string | null => {
  const rel = relative(cwd, resolve(cwd, file)).replaceAll('\\', '/');
  const match = rel.match(/^(apps|packages)\/([^/]+)\//);
  if (!match) return null;
  if (match[1] === 'apps') return `apps/${match[2]}`;
  if (match[2] === 'ui') return 'packages/ui';
  return 'apps/api';
};
