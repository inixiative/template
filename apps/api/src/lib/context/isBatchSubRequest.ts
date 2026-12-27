/**
 * @atlas
 * @kind utils
 * @partOf primitive:requestContext
 * @uses primitive:batch
 */
import type { Context } from 'hono';
import { batchContextById } from '#/modules/batch/services/batchRegistry';
import type { AppEnv } from '#/types/appEnv';

// why: x-batch-id alone is spoofable; only ids currently in batchRegistry belong to a real batch
export const isBatchSubRequest = (c: Context<AppEnv>): boolean => {
  const batchId = c.req.header('x-batch-id');
  return Boolean(batchId && batchContextById(batchId));
};
