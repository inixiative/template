import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterAdminRoutes, autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import { registerRoute } from '#/lib/utils/registerRoute';
import { contactInfoController } from '#/modules/contact/controllers/contactInfo';
import { contactInfoRoute } from '#/modules/contact/routes/contactInfo';
import type { AppEnv } from '#/types/appEnv';

export const contactRouter = new OpenAPIHono<AppEnv>();

registerRoute(contactRouter, contactInfoRoute, contactInfoController);

await autoRegisterRoutes(contactRouter, import.meta.dirname);

export const adminContactRouter = new OpenAPIHono<AppEnv>();

await autoRegisterAdminRoutes(adminContactRouter, import.meta.dirname);
