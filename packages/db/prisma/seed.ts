#!/usr/bin/env bun
/**
 * @atlas
 * @kind seed
 * @partOf infrastructure:seed
 * @uses primitive:shared, infrastructure:prisma
 */

import { type AccessorName, db } from '@template/db';
import { auditActorContext, nullAuditActor } from '@template/db/lib/auditActorContext';
import { LogScope, log } from '@template/shared/logger';
import {
  ConcurrencyType,
  minimumConcurrencyLimitFor,
  runAllWithConcurrencyLimit,
} from '@template/shared/utils';
import { isUuidV7 } from '@template/shared/utils/isUuidV7';
import { isEmptyObject, omit, pickBy } from 'es-toolkit';
import { seeds } from './seeds';

export type SeedFile<T = Record<string, unknown>> = {
  model: AccessorName;
  records: (Partial<T> & { id: string; prime?: boolean })[];
  createOnly?: boolean;
  updateOmitFields?: string[];
  savedByApp?: true;
};

export type SeedRecord = Record<string, unknown> & { id: string };

export type SeedSavers = Partial<Record<AccessorName, (record: SeedRecord) => Promise<unknown>>>;

const args = process.argv.slice(2);
const targetTable = args.find((arg) => !arg.startsWith('--'));
const includePrime = args.includes('--prime');

const checkUUIDUniqueness = () => {
  const idDictionary: Record<
    string,
    Array<{ model: string; record: Record<string, unknown> }>
  > = {};

  for (const { model, records } of seeds) {
    for (const record of records) {
      const id = record.id as string;

      if (!id) continue;
      if (!isUuidV7(id)) {
        log.error('Invalid uuidv7:', { model, id, record }, LogScope.seed);
        throw new Error('ID must be a valid uuidv7');
      }

      idDictionary[id] = idDictionary[id] || [];
      idDictionary[id].push({ model: String(model), record });
    }
  }

  const duplicates = pickBy(idDictionary, (entries) => entries.length > 1);

  if (!isEmptyObject(duplicates)) {
    log.error('Duplicate UUIDs detected:', duplicates, LogScope.seed);
    throw new Error('Duplicate UUIDs detected');
  }
};

export const seedTable = async (seedFile: SeedFile, savers: SeedSavers = {}): Promise<void> => {
  const delegate = db.delegate(seedFile.model);
  const save = savers[seedFile.model];
  if (seedFile.savedByApp && !save)
    throw new Error(
      `${seedFile.model} seeds persist through the app's save path and its guards; run the api seed (apps/api/scripts/seed.ts)`,
    );

  const eligibleRecords = seedFile.records.filter((record) => {
    // Skip prime data in production
    if (record.prime && process.env.NODE_ENV === 'production') return false;

    // Skip prime data unless --prime flag
    if (record.prime && !includePrime) return false;

    return true;
  });

  if (eligibleRecords.length === 0) {
    log.info(`Skipping ${seedFile.model} (no eligible records)`, LogScope.seed);
    return;
  }

  log.info(`Seeding ${seedFile.model} (${eligibleRecords.length} records)...`, LogScope.seed);

  if (seedFile.savedByApp && save) {
    for (const raw of eligibleRecords) {
      const record = omit(raw, ['prime']) as SeedRecord;
      await save(record);
      log.success(`  - Saved: ${record.id}`, LogScope.seed);
    }
    return;
  }

  const concurrency = minimumConcurrencyLimitFor([ConcurrencyType.db]) || 10;

  await runAllWithConcurrencyLimit(
    eligibleRecords.map((record) => async () => {
      const data = omit(record, ['prime']);
      const id = data.id as string;

      const updateData = seedFile.createOnly
        ? {}
        : omit(data, ['id', ...(seedFile.updateOmitFields ?? [])]);

      await db.txn(async () => {
        await db.findForUpdate(seedFile.model, { id }, { upserting: true });
        await delegate.upsert({ where: { id }, create: data, update: updateData });
      });
      log.success(`  - Upserted: ${id}`, LogScope.seed);
    }),
    concurrency,
  );
};

const SEED_ACTOR = { ...nullAuditActor, actorJobName: 'seed' };

export const seed = (savers: SeedSavers = {}) =>
  auditActorContext.scope(SEED_ACTOR, async () => {
    const isProduction = process.env.NODE_ENV === 'production';

    log.info('Starting database seed...', LogScope.seed);
    if (isProduction) log.warn('Running in PRODUCTION mode', LogScope.seed);
    if (includePrime) log.info('Including PRIME development data', LogScope.seed);
    if (targetTable) log.info(`Target table: ${targetTable}`, LogScope.seed);

    checkUUIDUniqueness();

    for (const seedFile of seeds) {
      if (targetTable && seedFile.model !== targetTable) continue;

      await seedTable(seedFile, savers);
    }

    log.success('Seed completed!', LogScope.seed);
  });

if (import.meta.main) {
  seed()
    .then(() => process.exit(0))
    .catch((error) => {
      log.error('Seed failed:', error, LogScope.seed);
      process.exit(1);
    });
}
