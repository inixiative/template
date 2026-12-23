import { afterEach, beforeEach, describe, expect, it, type Mock, spyOn } from 'bun:test';
import type { CronJob, User } from '@template/db/generated/client/client';
import { PlatformRole } from '@template/db/generated/client/enums';
import {
  cleanupTouchedTables,
  createCronJob,
  createUser,
  nextFactorySequenceNumber,
} from '@template/db/test';
import * as enqueueModule from '#/jobs/enqueue';
import { JobLane, JobType } from '#/jobs/types';
import { adminCronJobRouter } from '#/modules/admin/cronJob';
import { createTestApp } from '#tests/createTestApp';
import { useRealJobsQueue } from '#tests/utils/realJobsQueue';
import { del, get, parseErrorBody, parseSuccessBody, patch, post } from '#tests/utils/request';

useRealJobsQueue();

describe('admin/cronJob', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let superadmin: User;

  beforeEach(async () => {
    const { entity: admin } = await createUser({ platformRole: PlatformRole.superadmin });
    superadmin = admin;

    const harness = createTestApp({
      mockUser: superadmin,
      mount: [(app) => app.route('/api/admin/cronJob', adminCronJobRouter)],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  describe('GET /api/admin/cronJob', () => {
    it('returns all cron jobs', async () => {
      const name = `list-test-${nextFactorySequenceNumber()}`;
      await createCronJob({ name });

      const response = await fetch(get('/api/admin/cronJob'));
      const { data } = await parseSuccessBody<CronJob[]>(response);
      expect(response.status).toBe(200);
      expect(Array.isArray(data)).toBe(true);
      expect(data.some((j) => j.name === name)).toBe(true);
    });
  });

  describe('POST /api/admin/cronJob', () => {
    it('creates a cron job', async () => {
      const seq = nextFactorySequenceNumber();
      const response = await fetch(
        post('/api/admin/cronJob', {
          name: `new-cron-${seq}`,
          jobId: `new-job-${seq}`,
          description: null,
          pattern: '*/5 * * * *',
          handler: 'sendWebhook',
          payload: null,
          enabled: true,
          maxAttempts: 3,
          backoffMs: 5000,
          createdById: null,
        }),
      );
      const { data } = await parseSuccessBody<CronJob>(response);
      expect(response.status).toBe(201);
      expect(data.name).toBe(`new-cron-${seq}`);
      expect(data.pattern).toBe('*/5 * * * *');
    });

    it('rejects duplicate name', async () => {
      const name = `duplicate-${nextFactorySequenceNumber()}`;
      await createCronJob({ name });

      const response = await fetch(
        post('/api/admin/cronJob', {
          name,
          jobId: `dup-job-${nextFactorySequenceNumber()}`,
          description: null,
          pattern: '0 * * * *',
          handler: 'sendWebhook',
          payload: null,
          enabled: true,
          maxAttempts: 3,
          backoffMs: 5000,
          createdById: null,
        }),
      );
      await parseErrorBody(response);
      expect(response.status).toBe(409);
    });
  });

  describe('GET /api/admin/cronJob/:id', () => {
    it('returns a cron job by id', async () => {
      const name = `read-test-${nextFactorySequenceNumber()}`;
      const { entity: cronJob } = await createCronJob({ name });

      const response = await fetch(get(`/api/admin/cronJob/${cronJob.id}`));
      const { data } = await parseSuccessBody<CronJob>(response);
      expect(response.status).toBe(200);
      expect(data.id).toBe(cronJob.id);
      expect(data.name).toBe(name);
    });
  });

  describe('PATCH /api/admin/cronJob/:id', () => {
    it('updates a cron job', async () => {
      const { entity: cronJob } = await createCronJob({
        name: `update-test-${nextFactorySequenceNumber()}`,
        enabled: true,
      });

      const response = await fetch(
        patch(`/api/admin/cronJob/${cronJob.id}`, {
          enabled: false,
          description: 'Updated description',
        }),
      );
      const { data } = await parseSuccessBody<CronJob>(response);
      expect(response.status).toBe(200);
      expect(data.enabled).toBe(false);
      expect(data.description).toBe('Updated description');
    });
  });

  describe('DELETE /api/admin/cronJob/:id', () => {
    it('deletes a cron job', async () => {
      const { entity: cronJob } = await createCronJob({
        name: `delete-test-${nextFactorySequenceNumber()}`,
      });

      const response = await fetch(del(`/api/admin/cronJob/${cronJob.id}`));
      expect(response.status).toBe(204);

      const deleted = await db.cronJob.findUnique({ where: { id: cronJob.id } });
      expect(deleted).toBeNull();
    });
  });

  describe('POST /api/admin/cronJob/:id/trigger', () => {
    let enqueueSpy: Mock<typeof enqueueModule.enqueueJob>;

    beforeEach(() => {
      enqueueSpy = spyOn(enqueueModule, 'enqueueJob').mockResolvedValue({
        jobId: 'mock',
        name: 'hardDeleteRecordsPastRetention',
      });
    });

    afterEach(() => {
      enqueueSpy.mockRestore();
    });

    it("runs the row's handler now, with the row's payload, attempts and backoff", async () => {
      const { entity: cronJob } = await createCronJob({ maxAttempts: 7, backoffMs: 1234 });

      const response = await fetch(post(`/api/admin/cronJob/${cronJob.id}/trigger`, {}));
      expect(response.status).toBe(204);
      expect(enqueueSpy.mock.calls).toEqual([
        [
          'hardDeleteRecordsPastRetention',
          { model: 'WebhookEvent', retentionDays: 90 },
          {
            id: cronJob.id,
            type: JobType.cronTrigger,
            lane: undefined,
            attempts: 7,
            backoff: { type: 'exponential', delay: 1234 },
          },
        ],
      ]);
    });

    it('triggers with no request body at all', async () => {
      const { entity: cronJob } = await createCronJob();

      const response = await fetch(
        new Request(`http://t/api/admin/cronJob/${cronJob.id}/trigger`, { method: 'POST' }),
      );
      expect(response.status).toBe(204);
      expect(enqueueSpy).toHaveBeenCalledTimes(1);
    });

    it('runs on the lane the caller names, and rejects an unknown lane without running', async () => {
      const { entity: cronJob } = await createCronJob();
      const trigger = (lane: string) =>
        fetch(post(`/api/admin/cronJob/${cronJob.id}/trigger`, { lane }));

      expect((await trigger('medium')).status).toBe(422);
      expect(enqueueSpy).not.toHaveBeenCalled();

      expect((await trigger('slow')).status).toBe(204);
      expect(enqueueSpy.mock.calls.map(([, , options]) => options?.lane)).toEqual([JobLane.slow]);
    });
  });
});
