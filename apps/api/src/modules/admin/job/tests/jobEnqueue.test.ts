import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import type { User } from '@template/db/generated/client/client';
import { PlatformRole } from '@template/db/generated/client/enums';
import { cleanupTouchedTables, createUser } from '@template/db/test';
import { SLOW_LANE_PRIORITY } from '#/jobs/lanePriority';
import { adminJobRouter } from '#/modules/admin/job';
import type { JobEnqueueResponse } from '#/modules/admin/job/routes/jobEnqueue';
import { createTestApp } from '#tests/createTestApp';
import { parseErrorBody, parseSuccessBody, post } from '#tests/utils/request';

describe('admin/job', () => {
  let fetch: ReturnType<typeof createTestApp>['fetch'];
  let db: ReturnType<typeof createTestApp>['db'];
  let user: User;

  beforeEach(async () => {
    const { entity: u } = await createUser({ platformRole: PlatformRole.superadmin });
    user = u;

    const harness = createTestApp({
      mockUser: user,
      mount: [(app) => app.route('/api/admin/job', adminJobRouter)],
    });
    fetch = harness.fetch;
    db = harness.db;
  });

  afterEach(async () => {
    await cleanupTouchedTables(db);
  });

  describe('POST /api/admin/job', () => {
    it('enqueues a job with valid handler', async () => {
      const response = await fetch(
        post('/api/admin/job', {
          handler: 'hardDeleteRecordsPastRetention',
          payload: { model: 'WebhookEvent', retentionDays: 90 },
        }),
      );
      const { data } = await parseSuccessBody<JobEnqueueResponse>(response);

      expect(response.status).toBe(201);
      expect(data.name).toBe('hardDeleteRecordsPastRetention');
      expect(data.enqueuedAt).toBeDefined();
    });

    it('enqueues a job with options', async () => {
      const response = await fetch(
        post('/api/admin/job', {
          handler: 'hardDeleteRecordsPastRetention',
          payload: { model: 'WebhookEvent', retentionDays: 90 },
          options: {
            priority: 5,
            delay: 1000,
            attempts: 3,
          },
        }),
      );
      const { data } = await parseSuccessBody<JobEnqueueResponse>(response);

      expect(response.status).toBe(201);
      expect(data.name).toBe('hardDeleteRecordsPastRetention');
    });

    it('accepts a lane override', async () => {
      const response = await fetch(
        post('/api/admin/job', {
          handler: 'hardDeleteRecordsPastRetention',
          payload: { model: 'WebhookEvent', retentionDays: 90 },
          options: { lane: 'slow' },
        }),
      );

      expect(response.status).toBe(201);
    });

    it('rejects an unknown lane', async () => {
      const response = await fetch(
        post('/api/admin/job', {
          handler: 'hardDeleteRecordsPastRetention',
          payload: { model: 'WebhookEvent', retentionDays: 90 },
          options: { lane: 'medium' },
        }),
      );

      expect(response.status).toBe(422);
    });

    it('accepts the slow-lane priority and rejects anything past it', async () => {
      const at = await fetch(
        post('/api/admin/job', {
          handler: 'hardDeleteRecordsPastRetention',
          payload: { model: 'WebhookEvent', retentionDays: 90 },
          options: { priority: SLOW_LANE_PRIORITY },
        }),
      );
      const past = await fetch(
        post('/api/admin/job', {
          handler: 'hardDeleteRecordsPastRetention',
          payload: { model: 'WebhookEvent', retentionDays: 90 },
          options: { priority: SLOW_LANE_PRIORITY + 1 },
        }),
      );

      expect(at.status).toBe(201);
      expect(past.status).toBe(422);
    });

    it('rejects invalid handler name', async () => {
      const response = await fetch(
        post('/api/admin/job', {
          handler: 'invalidHandler',
          payload: {},
        }),
      );
      const body = await parseErrorBody(response);

      expect(response.status).toBe(422);
      expect(body.error).toBeDefined();
    });
  });
});
