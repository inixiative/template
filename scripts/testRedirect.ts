// Preloaded by root bunfig.toml: redirects workspace tests to their workspace
// bunfig (via `bun run --cwd <workspace> test`), while letting root-level tests
// fall through. Only Bun's first matched test file (`process.argv[1]`) is inspected.
import { realpathSync } from 'node:fs';
import { workspaceOfTestFile } from './test/workspaceOfTestFile';

const resolveFile = (p: string): string => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};

if (!process.env.__TEST_REDIRECT__ && process.argv[1]) {
  const workspace = workspaceOfTestFile(resolveFile(process.argv[1]), realpathSync(process.cwd()));
  if (workspace) {
    const result = Bun.spawnSync({
      cmd: ['bun', 'run', '--cwd', workspace, 'test'],
      env: { ...process.env, __TEST_REDIRECT__: '1' },
      stdio: ['inherit', 'inherit', 'inherit'],
    });
    process.exit(result.exitCode ?? 1);
  }
}
