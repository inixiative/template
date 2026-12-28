import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import type { AppEnv } from '#/types/appEnv';

export const resourceBindingRouter = new OpenAPIHono<AppEnv>();

await autoRegisterRoutes(resourceBindingRouter, import.meta.dirname);
