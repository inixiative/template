import { OpenAPIHono } from '@hono/zod-openapi';
import { registerRoute } from '#/lib/utils/registerRoute';
import { auditLogReadManyController } from '#/modules/admin/auditLog/controllers/auditLogReadMany';
import { auditLogReadManyRoute } from '#/modules/admin/auditLog/routes/auditLogReadMany';
import type { AppEnv } from '#/types/appEnv';

export const adminAuditLogRouter = new OpenAPIHono<AppEnv>();

registerRoute(adminAuditLogRouter, auditLogReadManyRoute, auditLogReadManyController);
