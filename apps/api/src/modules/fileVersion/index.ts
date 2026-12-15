import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import type { AppEnv } from '#/types/appEnv';

export const fileVersionRouter = new OpenAPIHono<AppEnv>();

await autoRegisterRoutes(fileVersionRouter, import.meta.dirname);
