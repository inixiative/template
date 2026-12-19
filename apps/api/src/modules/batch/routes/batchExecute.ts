/**
 * @atlas
 * @kind route
 * @partOf primitive:batch
 * @uses primitive:routeTemplates
 */
import { z } from '@hono/zod-openapi';
import { batchLimits } from '@template/shared/utils';
import { actionRoute } from '#/lib/routeTemplates';
import { validateAuthenticatedMiddleware } from '#/middleware/auth/validateAuthenticatedMiddleware';
import { batchExecutionStrategyEnum, batchStatusEnum } from '#/modules/batch/constants';
import { Modules } from '#/modules/modules';

const batchRequestSchema = z.object({
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  path: z.string(),
  body: z.any().optional(),
  headers: z.record(z.string(), z.string()).optional(),
});

const batchExecuteBodySchema = z.object({
  requests: z.array(z.array(batchRequestSchema)).max(10, 'Maximum 10 rounds allowed'),
  strategy: z.enum(batchExecutionStrategyEnum).default('allowFailures'),
  headers: z.record(z.string(), z.string()).optional(),
});

const batchResultSchema = z.object({
  status: z.number(),
  body: z.any(),
  error: z.string().optional(),
});

const batchExecuteResponseSchema = z.object({
  batch: z.array(z.array(batchResultSchema)),
  summary: z.object({
    totalRounds: z.number(),
    completedRounds: z.number(),
    totalRequests: z.number(),
    successfulRequests: z.number(),
    failedRequests: z.number(),
    strategy: z.string(),
    status: z.enum(batchStatusEnum),
  }),
});

export const batchExecuteRoute = actionRoute({
  model: Modules.batch,
  action: 'execute',
  skipId: true,
  selfAuthorized: 'batchExecute',
  forbid: { batch: true },
  middleware: [validateAuthenticatedMiddleware],
  bodySchema: batchExecuteBodySchema,
  bodyRefinement: ({ requests }: z.infer<typeof batchExecuteBodySchema>, ctx) => {
    if (requests.some((round) => round.length > batchLimits.requestsPerRound))
      ctx.addIssue({
        code: 'custom',
        path: ['requests'],
        message: `Maximum ${batchLimits.requestsPerRound} requests per round`,
      });
    if (requests.flat().length > batchLimits.requestsPerBatch)
      ctx.addIssue({
        code: 'custom',
        path: ['requests'],
        message: `Maximum ${batchLimits.requestsPerBatch} total requests`,
      });
  },
  responseSchema: batchExecuteResponseSchema,
  description: 'Execute multiple API requests in batches with interpolation support',
});
