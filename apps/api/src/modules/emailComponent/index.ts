import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterAdminRoutes, autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import type { AppEnv } from '#/types/appEnv';

export const emailComponentRouter = new OpenAPIHono<AppEnv>();

await autoRegisterRoutes(emailComponentRouter, import.meta.dirname);

export const adminEmailComponentRouter = new OpenAPIHono<AppEnv>();

await autoRegisterAdminRoutes(adminEmailComponentRouter, import.meta.dirname);
