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

    it.each([
      ['accepts a lane override', { lane: 'slow' }, 201],
      ['rejects an unknown lane', { lane: 'medium' }, 422],
      ['accepts the slow-lane priority', { priority: SLOW_LANE_PRIORITY }, 201],
      ['rejects a priority past the slow lane', { priority: SLOW_LANE_PRIORITY + 1 }, 422],
    ])('%s', async (_case, options, status) => {
      const response = await fetch(
        post('/api/admin/job', {
          handler: 'hardDeleteRecordsPastRetention',
          payload: { model: 'WebhookEvent', retentionDays: 90 },
          options,
        }),
      );

      expect(response.status).toBe(status);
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
