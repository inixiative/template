/**
 * @atlas
 * @kind route
 * @partOf feature:email, superadmin
 * @uses primitive:routeTemplates
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterAdminRoutes } from '#/lib/utils/autoRegisterRoutes';
import type { AppEnv } from '#/types/appEnv';

export const adminCommunicationLogRouter = new OpenAPIHono<AppEnv>();

await autoRegisterAdminRoutes(adminCommunicationLogRouter, import.meta.dirname);
