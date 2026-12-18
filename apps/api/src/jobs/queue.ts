/**
 * @atlas
 * @kind client
 * @partOf primitive:jobs
 * @uses infrastructure:redis
 */
import { createRedisConnection } from '@template/db';
import { LogScope } from '@template/shared/logger';
import { Queue } from 'bullmq';
import { resolveBullmqRedisUrl } from '#/jobs/bullmqRedisUrl';
import type { JobsQueue } from '#/jobs/types';

// BullMQ Queue needs its own connection (separate from Worker)
const redis = createRedisConnection(LogScope.job, resolveBullmqRedisUrl());

const baseQueue = new Queue('jobs', {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { age: 7 * 24 * 60 * 60, count: 100 },
    removeOnFail: { age: 30 * 24 * 60 * 60 },
    keepLogs: 1000,
  },
});

export const queue = Object.assign(baseQueue, { redis }) as JobsQueue;
