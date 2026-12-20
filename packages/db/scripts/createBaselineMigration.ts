/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineDdl } from '@inixiative/prisma-ddl/postgresql';
import { ddl } from '@template/db/prisma/ddl';
import { xor } from 'lodash-es';
import {
  BASELINE_MIGRATION,
  fetchMigrationNames,
  migrationSqlPath,
  migrationsDir,
} from './migrations';
import { fetchMigratedDdlDefinition, writeMigrationWithDdl } from './writeMigrationWithDdl';

const packageRoot = join(import.meta.dirname, '..');

export const createBaselineMigration = async (): Promise<'created' | 'exists'> => {
  const migrations = fetchMigrationNames();
  const hasBaseline = migrations.length === 1 && migrations[0] === BASELINE_MIGRATION;
  if (migrations.length > 0 && !hasBaseline) {
    throw new Error(
      `prisma/migrations already holds ${migrations.join(', ')}; a baseline is only created once, before any migration`,
    );
  }

  const diff = Bun.spawnSync(
    [
      'bun',
      'run',
      'prisma',
      'migrate',
      'diff',
      '--from-empty',
      '--to-schema',
      'prisma/schema',
      '--script',
    ],
    { cwd: packageRoot, stdout: 'pipe', stderr: 'pipe' },
  );
  if (diff.exitCode !== 0) throw new Error(`prisma migrate diff failed: ${diff.stderr.toString()}`);
  const prismaSql = diff.stdout.toString();

  if (hasBaseline) {
    const written = readFileSync(migrationSqlPath(BASELINE_MIGRATION), 'utf8');
    const saved = fetchMigratedDdlDefinition();
    const { before, after } = ddl.migrationSqlParts(saved);
    // A removed extension needs no SQL later, but the baseline would still install it.
    const isCurrent = saved && !before && !after && !xor(saved.extensions, ddl.extensions).length;
    if (isCurrent && written === defineDdl(saved).composeMigrationSql(null, prismaSql))
      return 'exists';
    throw new Error(
      `prisma/migrations/${BASELINE_MIGRATION} was written for an older schema. Delete it and launch again.`,
    );
  }

  mkdirSync(join(migrationsDir, BASELINE_MIGRATION), { recursive: true });
  writeMigrationWithDdl(BASELINE_MIGRATION, prismaSql);
  writeFileSync(join(migrationsDir, 'migration_lock.toml'), 'provider = "postgresql"\n');
  return 'created';
};

if (import.meta.main) {
  const result = await createBaselineMigration();
  console.log(
    result === 'created'
      ? `Created prisma/migrations/${BASELINE_MIGRATION}; commit it with the launch.`
      : `prisma/migrations/${BASELINE_MIGRATION} already exists.`,
  );
}
