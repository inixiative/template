import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import { registerRoute } from '#/lib/utils/registerRoute';
import { segmentInfoController } from '#/modules/segment/controllers/segmentInfo';
import { segmentInfoRoute } from '#/modules/segment/routes/segmentInfo';
import type { AppEnv } from '#/types/appEnv';

export const segmentRouter = new OpenAPIHono<AppEnv>();

registerRoute(segmentRouter, segmentInfoRoute, segmentInfoController);

await autoRegisterRoutes(segmentRouter, import.meta.dirname);
