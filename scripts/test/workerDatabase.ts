/**
 * @atlas
 * @kind script
 * @partOf primitive:testFactories
 * @uses infrastructure:prisma
 */
import { SQL } from 'bun';
import { isLocalDatabaseUrl } from '../db/requireLocalDatabase';

const POOL_MAX_PER_WORKER = '4';

const quoteIdentifier = (name: string) => `"${name.replaceAll('"', '""')}"`;

const cloneTestDatabaseForThisWorker = async () => {
  if (!process.env.DATABASE_URL) return null;
  const url = new URL(process.env.DATABASE_URL);
  const testDatabase = decodeURIComponent(url.pathname.slice(1));
  if (!isLocalDatabaseUrl(url.toString()) || !testDatabase.includes('test')) {
    throw new Error(`Refused: ${url.hostname}/${testDatabase} is not a local test database.`);
  }
  const workerDatabase = `${testDatabase}_w${process.env.BUN_TEST_WORKER_ID ?? '0'}`;

  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const admin = await new SQL(adminUrl.toString(), { max: 1 }).reserve();

  const [{ held }] = await admin<{ held: boolean }[]>`
    SELECT pg_try_advisory_lock(hashtextextended(${workerDatabase}, 0)) AS held
  `;
  if (!held) throw new Error(`another test run is using ${workerDatabase}`);

  await admin`
    SELECT pg_terminate_backend(pid) FROM pg_stat_activity
    WHERE datname = ${testDatabase} AND pid <> pg_backend_pid()
  `;
  await admin.unsafe(`DROP DATABASE IF EXISTS ${quoteIdentifier(workerDatabase)} WITH (FORCE)`);
  await admin.unsafe(
    `CREATE DATABASE ${quoteIdentifier(workerDatabase)} TEMPLATE ${quoteIdentifier(testDatabase)}`,
  );

  url.pathname = `/${workerDatabase}`;
  process.env.DATABASE_URL = url.toString();
  process.env.DB_POOL_MAX ??= POOL_MAX_PER_WORKER;
  return admin;
};

// The lock lasts as long as this connection, so it stays open until the process exits.
const _workerDatabaseHold = await cloneTestDatabaseForThisWorker();
