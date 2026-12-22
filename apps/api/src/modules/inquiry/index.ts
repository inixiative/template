import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterAdminRoutes, autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import { registerRoute } from '#/lib/utils/registerRoute';
import { inquiryInfoController } from '#/modules/inquiry/controllers/inquiryInfo';
import { inquiryInfoRoute } from '#/modules/inquiry/routes/inquiryInfo';
import type { AppEnv } from '#/types/appEnv';

export const inquiryRouter = new OpenAPIHono<AppEnv>();

registerRoute(inquiryRouter, inquiryInfoRoute, inquiryInfoController);

await autoRegisterRoutes(inquiryRouter, import.meta.dirname);

export const adminInquiryRouter = new OpenAPIHono<AppEnv>();

await autoRegisterAdminRoutes(adminInquiryRouter, import.meta.dirname);
