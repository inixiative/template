import { OpenAPIHono } from '@hono/zod-openapi';
import { toOpenApi } from '#/lib/routeTemplates/utils';
import { autoRegisterAdminRoutes, autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import { emailTemplateInfoController } from '#/modules/emailTemplate/controllers/emailTemplateInfo';
import { emailTemplateInfoRoute } from '#/modules/emailTemplate/routes/emailTemplateInfo';
import type { AppEnv } from '#/types/appEnv';

export const emailTemplateRouter = new OpenAPIHono<AppEnv>();

emailTemplateRouter.openapi(toOpenApi(emailTemplateInfoRoute), emailTemplateInfoController);

await autoRegisterRoutes(emailTemplateRouter, import.meta.dirname);

export const adminEmailTemplateRouter = new OpenAPIHono<AppEnv>();

await autoRegisterAdminRoutes(adminEmailTemplateRouter, import.meta.dirname);
