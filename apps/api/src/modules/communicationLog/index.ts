/**
 * @atlas
 * @kind route
 * @partOf feature:email
 * @uses primitive:routeTemplates
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterAdminRoutes, autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import type { AppEnv } from '#/types/appEnv';

export const communicationLogRouter = new OpenAPIHono<AppEnv>();

await autoRegisterRoutes(communicationLogRouter, import.meta.dirname);

export const adminCommunicationLogRouter = new OpenAPIHono<AppEnv>();

await autoRegisterAdminRoutes(adminCommunicationLogRouter, import.meta.dirname);
