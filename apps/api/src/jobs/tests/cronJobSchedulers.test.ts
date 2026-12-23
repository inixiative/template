import { afterEach, describe, expect, it } from 'bun:test';
import { db } from '@template/db';
import { cleanupTouchedTables, createCronJob } from '@template/db/test';
import { jobHandlers } from '#/jobs/handlers';
import { registerCronJobs } from '#/jobs/registerCronJobs';
import { withCronJobsLock } from '#/jobs/withCronJobsLock';
import { useRealJobsQueue } from '#tests/utils/realJobsQueue';

const handler = 'reconcileEveryHealthyDynamicSegment';
const patterns = ['17 3 * * *', '19 5 * * *'] as const;

const jobs = useRealJobsQueue();

const newJobId = () => `scheduler-test-${Bun.randomUUIDv7()}`;
const createScheduledCronJob = async (pattern: string = patterns[0]) =>
  (await createCronJob({ jobId: newJobId(), handler, pattern })).entity;

afterEach(async () => {
  await cleanupTouchedTables(db);
});

describe('registerCronJobs reconciles the schedulers with the enabled rows', () => {
  it('keeps enabled schedules, disables jobs whose handler was retired and removes orphans and legacy repeatables', async () => {
    const enabledJob = await createScheduledCronJob(patterns[1]);
    const legacyKey = new Bun.CryptoHasher('md5').update(enabledJob.jobId).digest('hex');
    const { redis } = jobs();
    const repeatKey = jobs().realQueue.toKey('repeat');
    await redis.zadd(repeatKey, Date.now() + 60_000, legacyKey);
    await redis.hset(`${repeatKey}:${legacyKey}`, { name: handler, pattern: patterns[0] });
    expect((await jobs().realQueue.getJobSchedulers()).map(({ key }) => key)).toContain(legacyKey);
    const orphanKey = newJobId();
    await jobs().realQueue.upsertJobScheduler(
      orphanKey,
      { pattern: patterns[0] },
      { name: handler },
    );
    const { entity: jobWithRetiredHandler } = await createCronJob({
      jobId: newJobId(),
      handler: 'rotateEncryptionKeys',
      pattern: patterns[0],
    });
    const originalHandler = jobHandlers.rotateEncryptionKeys;
    Reflect.deleteProperty(jobHandlers, jobWithRetiredHandler.handler);
    try {
      await registerCronJobs();
    } finally {
      jobHandlers.rotateEncryptionKeys = originalHandler;
    }

    const ours = new Set<string | undefined>([
      enabledJob.jobId,
      legacyKey,
      orphanKey,
      jobWithRetiredHandler.jobId,
    ]);
    const remaining = (await jobs().realQueue.getJobSchedulers()).filter((scheduler) =>
      ours.has(scheduler.key),
    );
    expect(remaining.map((scheduler) => scheduler.key)).toEqual([enabledJob.jobId]);
    const delayedKeys = (await jobs().realQueue.getDelayed())
      .map((job) => job.repeatJobKey)
      .filter((key) => ours.has(key));
    expect(delayedKeys).toEqual([enabledJob.jobId]);

    expect(
      await db.cronJob.findUniqueOrThrow({ where: { id: jobWithRetiredHandler.id } }),
    ).toMatchObject({
      enabled: false,
    });
  });

  it('throws before removing orphaned schedulers when an upsert fails', async () => {
    await createScheduledCronJob();
    const orphanKey = newJobId();
    await jobs().realQueue.upsertJobScheduler(
      orphanKey,
      { pattern: patterns[0] },
      { name: handler },
    );
    jobs().upsertJobScheduler.mockImplementationOnce(() =>
      Promise.reject(new Error('Redis unavailable')),
    );

    await expect(registerCronJobs()).rejects.toThrow('Redis unavailable');

    const keys = (await jobs().realQueue.getJobSchedulers()).map((scheduler) => scheduler.key);
    expect(keys).toContain(orphanKey);
  });

  it('does not touch the schedulers while an admin write holds the cron-jobs lock', async () => {
    const cronJob = await createScheduledCronJob();
    await jobs().realQueue.removeJobScheduler(cronJob.jobId);
    let reconcile: Promise<void> | undefined;

    await withCronJobsLock(async () => {
      reconcile = registerCronJobs();
      await Bun.sleep(300);
      expect(await jobs().schedulerOf(cronJob.jobId)).toBeNull();
    });
    await reconcile;

    expect(await jobs().schedulerOf(cronJob.jobId)).toEqual({
      name: handler,
      pattern: patterns[0],
    });
  });
});

describe('the cronJobSync hook', () => {
  it('moves the scheduler when a row is edited, renamed and deleted', async () => {
    const row = await createScheduledCronJob();
    expect(await jobs().schedulerOf(row.jobId)).toEqual({ name: handler, pattern: patterns[0] });

    await db.cronJob.update({ where: { id: row.id }, data: { pattern: patterns[1] } });
    expect(await jobs().schedulerOf(row.jobId)).toEqual({ name: handler, pattern: patterns[1] });

    const renamed = newJobId();
    await db.cronJob.update({
      where: { id: row.id },
      data: { handler: 'hardDeleteRecordsPastRetention', jobId: renamed },
    });
    expect(await jobs().schedulerOf(row.jobId)).toBeNull();
    expect(await jobs().schedulerOf(renamed)).toEqual({
      name: 'hardDeleteRecordsPastRetention',
      pattern: patterns[1],
    });

    await db.cronJob.delete({ where: { id: row.id } });
    expect(await jobs().schedulerOf(renamed)).toBeNull();
  });

  it('re-syncs on an update that changes nothing', async () => {
    const row = await createScheduledCronJob();
    await jobs().realQueue.removeJobScheduler(row.jobId);

    await db.cronJob.update({ where: { id: row.id }, data: { pattern: row.pattern } });

    expect(await jobs().schedulerOf(row.jobId)).toEqual({ name: handler, pattern: patterns[0] });
  });
});
