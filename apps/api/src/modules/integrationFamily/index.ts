import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import type { AppEnv } from '#/types/appEnv';

export const integrationFamilyRouter = new OpenAPIHono<AppEnv>();

await autoRegisterRoutes(integrationFamilyRouter, import.meta.dirname);
