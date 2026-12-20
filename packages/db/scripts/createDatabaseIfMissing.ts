/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { Client, escapeIdentifier } from 'pg';

const MISSING_DATABASE = '3D000';

const runOn = async (url: string, sql: string): Promise<void> => {
  const client = new Client({ connectionString: url });
  try {
    await client.connect();
    await client.query(sql);
  } finally {
    await client.end();
  }
};

/** Prisma creates a missing database on `db push`, but the extensions have to go in before it runs. */
export const createDatabaseIfMissing = async (databaseUrl: string): Promise<void> => {
  try {
    await runOn(databaseUrl, 'SELECT 1');
  } catch (error) {
    if ((error as { code?: string }).code !== MISSING_DATABASE) throw error;
    const url = new URL(databaseUrl);
    const name = decodeURIComponent(url.pathname.slice(1));
    url.pathname = '/postgres';
    await runOn(url.toString(), `CREATE DATABASE ${escapeIdentifier(name)}`);
  }
};
