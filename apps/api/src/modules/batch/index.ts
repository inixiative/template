import { OpenAPIHono } from '@hono/zod-openapi';
import { registerRoute } from '#/lib/utils/registerRoute';
import { batchExecuteController } from '#/modules/batch/controllers/batchExecute';
import { batchExecuteRoute } from '#/modules/batch/routes/batchExecute';
import type { AppEnv } from '#/types/appEnv';

export const batchRouter = new OpenAPIHono<AppEnv>();

registerRoute(batchRouter, batchExecuteRoute, batchExecuteController);
