/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PostgresDdlDefinition } from '@inixiative/prisma-ddl/postgresql';
import { ddl } from '@template/db/prisma/ddl';

/** `prisma/ddl.ts` as of the newest migration. The next migration is worked out against it. */
export const ddlDefinitionPath = join(import.meta.dirname, '../prisma/ddl.definition.json');

/** `null` when no migration carries managed DDL yet. */
export const savedDdlDefinition = (): PostgresDdlDefinition | null =>
  existsSync(ddlDefinitionPath) ? JSON.parse(readFileSync(ddlDefinitionPath, 'utf8')) : null;

export const saveDdlDefinition = (): void =>
  writeFileSync(ddlDefinitionPath, `${JSON.stringify(ddl.definition, null, 2)}\n`);
