import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterAdminRoutes, autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import type { AppEnv } from '#/types/appEnv';

export const emailTemplateRouter = new OpenAPIHono<AppEnv>();

await autoRegisterRoutes(emailTemplateRouter, import.meta.dirname);

export const adminEmailTemplateRouter = new OpenAPIHono<AppEnv>();

await autoRegisterAdminRoutes(adminEmailTemplateRouter, import.meta.dirname);
