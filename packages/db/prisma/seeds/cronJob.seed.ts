/**
 * @atlas
 * @kind seed
 * @partOf infrastructure:seed
 * @uses none
 */
import type { CronJob } from '../../src/generated/client/client';
import type { SeedFile } from '../seed';

// Cron schedules live in the DB (registerCronJobs.ts loads enabled rows on
// startup; the CronJob sync hook keeps BullMQ in step). Each seed run syncs a
// system row's name, jobId, handler and description from code, so a rename lands
// on deploy; the fields admins edit (pattern, enabled, payload, retry policy) are
// set on insert only.
//
// Multiple stale-data cleanups share one handler (hardDeleteRecordsPastRetention) — model +
// retentionDays + optional filters are baked into the payload. Add a row to
// schedule a new model's cleanup; no new handler needed.
export const cronJobSeeds: SeedFile<CronJob> = {
  model: 'cronJob',
  updateOmitFields: ['pattern', 'enabled', 'payload', 'maxAttempts', 'backoffMs'],
  records: [
    {
      id: '01900000-0000-7000-8000-000000000001',
      name: 'hardDeleteAuditLogsPastRetention',
      jobId: 'hardDeleteAuditLogsPastRetention',
      description: 'Leave off while email versions reference append-only audit history.',
      pattern: '0 3 * * *', // 03:00 UTC daily
      enabled: false,
      handler: 'hardDeleteRecordsPastRetention',
      payload: { model: 'AuditLog', retentionDays: 365 },
      maxAttempts: 3,
      backoffMs: 5000,
    },
    {
      id: '01900000-0000-7000-8000-000000000002',
      name: 'hardDeleteWebhookEventsPastRetention',
      jobId: 'hardDeleteWebhookEventsPastRetention',
      description: 'Daily cleanup of WebhookEvent rows older than retentionDays.',
      pattern: '0 3 * * *',
      enabled: true,
      handler: 'hardDeleteRecordsPastRetention',
      payload: { model: 'WebhookEvent', retentionDays: 90 },
      maxAttempts: 3,
      backoffMs: 5000,
    },
    {
      id: '01900000-0000-7000-8000-000000000003',
      name: 'reconcileEveryHealthyDynamicSegment',
      jobId: 'reconcileEveryHealthyDynamicSegment',
      description:
        'Nightly backstop: pause unevaluable dynamic segments and reconcile the rest in dependency order.',
      pattern: '0 4 * * *',
      enabled: true,
      handler: 'reconcileEveryHealthyDynamicSegment',
      payload: null,
      maxAttempts: 3,
      backoffMs: 5000,
    },
    {
      id: '01900000-0000-7000-8000-000000000004',
      name: 'hardDeleteFlowsPastRetention',
      jobId: 'hardDeleteFlowsPastRetention',
      description: 'Deletes flows nobody has advanced for 15 minutes.',
      pattern: '*/5 * * * *',
      enabled: true,
      handler: 'hardDeleteRecordsPastRetention',
      payload: { model: 'Flow', retentionDays: 15 / (24 * 60), dateField: 'updatedAt' },
      maxAttempts: 3,
      backoffMs: 5000,
    },
    {
      id: '01900000-0000-7000-8000-000000000005',
      name: 'coordinateRollingCaches',
      jobId: 'coordinateRollingCaches',
      description:
        'Rolling-cache root: enqueues the refresh branch of every cache whose timer is about to run out.',
      // Every minute: must match ROLLING_CACHE_TICK_SECONDS (packages/db/src/redis/rollingCacheTypes.ts).
      pattern: '* * * * *',
      enabled: true,
      handler: 'coordinateRollingCaches',
      payload: null,
      maxAttempts: 3,
      backoffMs: 5000,
    },
    {
      id: '01900000-0000-7000-8000-000000000006',
      name: 'reconcileExpiredArtifactBindings',
      jobId: 'reconcileExpiredArtifactBindings',
      description:
        'Reconciles active ResourceBindings whose backing ArtifactPermission has expired (copy-on-revoke or soft-delete).',
      pattern: '*/5 * * * *',
      enabled: true,
      handler: 'reconcileExpiredArtifactBindings',
      payload: null,
      maxAttempts: 3,
      backoffMs: 5000,
    },
    {
      id: '01900000-0000-7000-8000-000000000007',
      name: 'sweepFileVersions',
      jobId: 'sweepFileVersions',
      description:
        'Expires stale pending FileVersion uploads and purges storage objects for tombstoned FileVersions past retention.',
      pattern: '*/15 * * * *',
      enabled: true,
      handler: 'sweepFileVersions',
      payload: { retentionDays: 30 },
      maxAttempts: 3,
      backoffMs: 5000,
    },
  ],
};
