import { OpenAPIHono } from '@hono/zod-openapi';
import { registerRoute } from '#/lib/utils/registerRoute';
import { jobEnqueueController } from '#/modules/admin/job/controllers/jobEnqueue';
import { jobEnqueueRoute } from '#/modules/admin/job/routes/jobEnqueue';
import type { AppEnv } from '#/types/appEnv';

export const adminJobRouter = new OpenAPIHono<AppEnv>();

registerRoute(adminJobRouter, jobEnqueueRoute, jobEnqueueController);
