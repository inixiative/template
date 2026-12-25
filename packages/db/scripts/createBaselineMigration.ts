/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  BASELINE_MIGRATION,
  ddlChangePath,
  fetchMigrationNames,
  migrationSqlPath,
  migrationsDir,
} from './migrations';

const packageRoot = join(import.meta.dirname, '..');

const writeBaseline = (folder: string): void => {
  const diff = Bun.spawnSync(
    [
      'bun',
      'run',
      'prisma-ddl',
      'migrate',
      'diff',
      '--from-empty',
      '--to-schema',
      'prisma/schema',
      '--script',
      '-o',
      join(folder, 'migration.sql'),
    ],
    { cwd: packageRoot, stdout: 'pipe', stderr: 'pipe' },
  );
  if (diff.exitCode !== 0)
    throw new Error(`prisma-ddl migrate diff failed: ${diff.stderr.toString()}`);
};

const sameFile = (written: string, candidate: string): boolean =>
  readFileSync(written, 'utf8') === readFileSync(candidate, 'utf8');

export const createBaselineMigration = async (): Promise<'created' | 'exists'> => {
  const migrations = fetchMigrationNames();
  const hasBaseline = migrations.length === 1 && migrations[0] === BASELINE_MIGRATION;
  if (migrations.length > 0 && !hasBaseline) {
    throw new Error(
      `prisma/migrations already holds ${migrations.join(', ')}; a baseline is only created once, before any migration`,
    );
  }

  const candidate = join(mkdtempSync(join(tmpdir(), 'baseline-')), BASELINE_MIGRATION);
  try {
    writeBaseline(candidate);
    const candidateSql = join(candidate, 'migration.sql');
    const candidateChange = join(candidate, 'ddl.change.json');
    if (hasBaseline) {
      const current =
        sameFile(migrationSqlPath(BASELINE_MIGRATION), candidateSql) &&
        sameFile(ddlChangePath(BASELINE_MIGRATION), candidateChange);
      if (current) return 'exists';
      throw new Error(
        `prisma/migrations/${BASELINE_MIGRATION} was written for an older schema. Delete it and launch again.`,
      );
    }
    cpSync(candidate, join(migrationsDir, BASELINE_MIGRATION), { recursive: true });
    writeFileSync(join(migrationsDir, 'migration_lock.toml'), 'provider = "postgresql"\n');
    return 'created';
  } finally {
    rmSync(join(candidate, '..'), { recursive: true, force: true });
  }
};

if (import.meta.main) {
  const result = await createBaselineMigration();
  console.log(
    result === 'created'
      ? `Created prisma/migrations/${BASELINE_MIGRATION}; commit it with the launch.`
      : `prisma/migrations/${BASELINE_MIGRATION} already exists.`,
  );
}
