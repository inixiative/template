import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import type { AppEnv } from '#/types/appEnv';

export const customerRelationshipRouter = new OpenAPIHono<AppEnv>();

await autoRegisterRoutes(customerRelationshipRouter, import.meta.dirname);
