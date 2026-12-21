import { afterEach, describe, expect, it } from 'bun:test';
import { join } from 'node:path';
import { db } from '@template/db';
import { createUser } from '@template/db/test/factories';
import { cleanupTouchedTables } from '@template/db/test/testTracker';

const dbPackageRoot = join(import.meta.dirname, '../..');

type PlanNode = {
  'Index Name'?: string;
  Plans?: PlanNode[];
};

type PlanEnvelope = {
  Plan: PlanNode;
};

const EXPECTED_TRIGRAM_INDEX_NAMES = [
  'Artifact_name_trgm_idx',
  'Contact_label_trgm_idx',
  'Contact_valueKey_trgm_idx',
  'EmailComponent_slug_trgm_idx',
  'EmailTemplate_name_trgm_idx',
  'EmailTemplate_slug_trgm_idx',
  'EmailTemplate_subject_trgm_idx',
  'IntegrationFamily_name_trgm_idx',
  'IntegrationResource_name_trgm_idx',
  'Integration_name_trgm_idx',
  'Organization_name_trgm_idx',
  'Organization_slug_trgm_idx',
  'Project_name_trgm_idx',
  'Segment_description_trgm_idx',
  'Segment_name_trgm_idx',
  'Setting_key_trgm_idx',
  'Setting_valueText_trgm_idx',
  'Space_name_trgm_idx',
  'Space_slug_trgm_idx',
  'TagCategory_name_trgm_idx',
  'Tag_name_trgm_idx',
  'Token_name_trgm_idx',
  'User_displayName_trgm_idx',
  'User_email_trgm_idx',
  'User_name_trgm_idx',
];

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

  it('provisions trigram GIN indexes on the searchable text columns', async () => {
    const rows = await fetchTrigramIndexes();
    const indexNames = rows.map((row) => row.indexname);
    expect(indexNames).toEqual(expect.arrayContaining(EXPECTED_TRIGRAM_INDEX_NAMES));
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
});
