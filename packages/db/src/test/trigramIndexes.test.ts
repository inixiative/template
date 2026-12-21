import { afterEach, describe, expect, it } from 'bun:test';
import { join } from 'node:path';
import { isRawWhereClient, isRawWhereLeaf } from '@inixiative/prisma-raw-where';
import { db, fingerprintRawWhereLeaves, TRIGRAM_FIELDS, trigramFieldFilter } from '@template/db';
import { createContact, createUser } from '@template/db/test/factories';
import { cleanupTouchedTables } from '@template/db/test/testTracker';

const dbPackageRoot = join(import.meta.dirname, '../..');

type PlanNode = {
  'Index Name'?: string;
  Plans?: PlanNode[];
};

type PlanEnvelope = {
  Plan: PlanNode;
};

const EXPECTED_TRIGRAM_INDEX_NAMES = Object.entries(TRIGRAM_FIELDS)
  .flatMap(([model, fields]) => fields.map((field) => `${model}_${field}_trgm_idx`))
  .sort();

const indexNamesInPlan = (node: PlanNode): string[] => {
  const names: string[] = [];
  if (node['Index Name']) names.push(node['Index Name']);
  for (const child of node.Plans ?? []) {
    names.push(...indexNamesInPlan(child));
  }
  return names;
};

const fetchTrigramIndexes = () =>
  db.$queryRaw<
    { indexname: string; indexdef: string }[]
  >`SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexdef LIKE '%gin_trgm_ops%' ORDER BY indexname`;

const fetchPlannedIndexNames = (pattern: string) =>
  db.txn(async () => {
    await db.$executeRaw`SET LOCAL enable_seqscan = off`;
    const rows = await db.$queryRaw<
      { 'QUERY PLAN': PlanEnvelope[] }[]
    >`EXPLAIN (FORMAT JSON) SELECT "id" FROM "User" WHERE ("name" ILIKE ${pattern} OR "email" ILIKE ${pattern})`;
    const plan = rows[0]?.['QUERY PLAN']?.[0]?.Plan;
    return plan ? indexNamesInPlan(plan) : [];
  });

describe('pg_trgm extension and trigram indexes', () => {
  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  it('provisions trigram GIN indexes for every column registered in TRIGRAM_FIELDS', async () => {
    const rows = await fetchTrigramIndexes();
    const indexNames = rows.map((row) => row.indexname);
    expect(indexNames.sort()).toEqual(EXPECTED_TRIGRAM_INDEX_NAMES);
    for (const row of rows) {
      expect(row.indexdef).toContain('USING gin');
      expect(row.indexdef).toContain('gin_trgm_ops');
    }
  });

  it('matches the declared @inixiative/prisma-ddl specification', () => {
    const result = Bun.spawnSync(['bun', 'run', '--silent', 'db:verify'], {
      cwd: dbPackageRoot,
      env: process.env,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString()).not.toContain('Managed DDL');
  });

  it('uses trigram indexes for case-insensitive OR contains search', async () => {
    const { entity: user } = await createUser({
      name: 'Phil Alexander Smith',
      email: 'phil.alexander.smith@example.com',
    });

    const plannedIndexNames = await fetchPlannedIndexNames('%alexander%');
    expect(plannedIndexNames).toContain('User_name_trgm_idx');
    expect(plannedIndexNames).toContain('User_email_trgm_idx');

    const matchedUsers = await db.user.findMany({
      where: {
        OR: [
          { name: { contains: 'alexander', mode: 'insensitive' } },
          { email: { contains: 'alexander', mode: 'insensitive' } },
        ],
      },
    });
    expect(matchedUsers.map((row) => row.id)).toEqual([user.id]);
  });

  it('executes trigramFieldFilter (wordSimilar and similar) through withRawWhere including 2VL NULL negation', async () => {
    expect(isRawWhereClient(db, 'postgres')).toBe(true);

    const { entity: phil } = await createUser({
      name: 'Phil Alexander Smith',
      email: 'phil.alexander.smith@example.com',
    });
    const { entity: other } = await createUser({
      name: 'Zoraida Quintero',
      email: 'zoraida.quintero@example.com',
    });
    const { entity: unnamed } = await createUser({
      name: null,
      email: 'unnamed@example.com',
    });
    const { entity: contact } = await createContact({
      userId: phil.id,
      ownerModel: 'User',
      type: 'email',
      value: { address: 'phil.alexander.smith@example.com' },
    });

    const userIds = [phil.id, other.id, unnamed.id];

    const wordSimilarUsers = await db.user.findMany({
      where: {
        id: { in: userIds },
        name: trigramFieldFilter('User', 'name', 'wordSimilar', 'Alexandr'),
      },
    });
    expect(wordSimilarUsers.map((row) => row.id)).toEqual([phil.id]);

    const shortWordOnFullSimilar = await db.user.findMany({
      where: {
        id: { in: userIds },
        name: trigramFieldFilter('User', 'name', 'similar', 'Phil'),
      },
    });
    expect(shortWordOnFullSimilar).toEqual([]);

    const fullStringSimilarUsers = await db.user.findMany({
      where: {
        id: { in: userIds },
        name: trigramFieldFilter('User', 'name', 'similar', 'Phil Alexandr Smith'),
      },
    });
    expect(fullStringSimilarUsers.map((row) => row.id)).toEqual([phil.id]);

    // Under NOT, nullable `name: null` row MUST be included (2VL via `IS TRUE`).
    const negatedUsers = await db.user.findMany({
      where: {
        id: { in: userIds },
        NOT: { name: trigramFieldFilter('User', 'name', 'wordSimilar', 'Alexandr') },
      },
    });
    expect(negatedUsers.map((row) => row.id).sort()).toEqual([other.id, unnamed.id].sort());

    const relationMatchedContacts = await db.contact.findMany({
      where: {
        id: contact.id,
        user: { name: trigramFieldFilter('User', 'name', 'wordSimilar', 'Alexandr') },
      },
    });
    expect(relationMatchedContacts.map((row) => row.id)).toEqual([contact.id]);
  });

  it('refuses unregistered columns in trigramFieldFilter and fingerprints rawWhere filters deterministically', () => {
    expect(() => trigramFieldFilter('User', 'image', 'wordSimilar', 'Phil')).toThrow(
      'User.image is not registered in TRIGRAM_FIELDS',
    );

    const firstFilter = trigramFieldFilter('User', 'name', 'wordSimilar', 'Alxander');
    const secondFilter = trigramFieldFilter('User', 'name', 'wordSimilar', 'Alxander');
    const differentTerm = trigramFieldFilter('User', 'name', 'wordSimilar', 'Zoraida');
    const differentOperator = trigramFieldFilter('User', 'name', 'similar', 'Alxander');

    expect(isRawWhereLeaf(firstFilter)).toBe(true);
    expect(firstFilter).not.toBe(secondFilter);
    expect(fingerprintRawWhereLeaves({ name: firstFilter })).toEqual(
      fingerprintRawWhereLeaves({ name: secondFilter }),
    );
    expect(fingerprintRawWhereLeaves({ name: firstFilter })).not.toEqual(
      fingerprintRawWhereLeaves({ name: differentTerm }),
    );
    expect(fingerprintRawWhereLeaves({ name: firstFilter })).not.toEqual(
      fingerprintRawWhereLeaves({ name: differentOperator }),
    );
  });
});
