/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const BASELINE_MIGRATION = '0_init';

export const migrationsDir = join(import.meta.dirname, '../prisma/migrations');

export const migrationSqlPath = (migration: string): string =>
  join(migrationsDir, migration, 'migration.sql');

export const ddlChangePath = (migration: string): string =>
  join(migrationsDir, migration, 'ddl.change.json');

/** Oldest first, the order Prisma applies them in. */
export const fetchMigrationNames = (): string[] =>
  existsSync(migrationsDir)
    ? readdirSync(migrationsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : [];
