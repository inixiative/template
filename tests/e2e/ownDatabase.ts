/**
 * @atlas
 * @kind script
 * @partOf primitive:testFactories
 * @uses infrastructure:prisma
 */
import { SQL } from 'bun';
import { isLocalDatabaseUrl } from '../../scripts/db/requireLocalDatabase';

const quoteIdentifier = (name: string) => `"${name.replaceAll('"', '""')}"`;

const copyTestDatabase = async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  const url = new URL(process.env.DATABASE_URL);
  const testDatabase = decodeURIComponent(url.pathname.slice(1));
  if (!isLocalDatabaseUrl(url.toString()) || !testDatabase.includes('test')) {
    throw new Error(`Refused: ${url.hostname}/${testDatabase} is not a local test database.`);
  }
  const ownDatabase = `${testDatabase}_pages`;

  const adminUrl = new URL(url);
  adminUrl.pathname = '/postgres';
  const admin = await new SQL(adminUrl.toString(), { max: 1 }).reserve();

  const [{ held }] = await admin<{ held: boolean }[]>`
    SELECT pg_try_advisory_lock(hashtextextended(${ownDatabase}, 0)) AS held
  `;
  if (!held) throw new Error(`another page check is using ${ownDatabase}`);

  await admin`
    SELECT pg_terminate_backend(pid) FROM pg_stat_activity
    WHERE datname = ${testDatabase} AND pid <> pg_backend_pid()
  `;
  await admin.unsafe(`DROP DATABASE IF EXISTS ${quoteIdentifier(ownDatabase)} WITH (FORCE)`);
  await admin.unsafe(
    `CREATE DATABASE ${quoteIdentifier(ownDatabase)} TEMPLATE ${quoteIdentifier(testDatabase)}`,
  );

  url.pathname = `/${ownDatabase}`;
  process.env.DATABASE_URL = url.toString();
  return admin;
};

// The lock lasts as long as this connection, so it stays open until the process exits.
const _ownDatabaseHold = await copyTestDatabase();
