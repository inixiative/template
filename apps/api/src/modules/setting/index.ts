/**
 * @atlas
 * @kind module
 * @partOf feature:setting
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import { autoRegisterAdminRoutes, autoRegisterRoutes } from '#/lib/utils/autoRegisterRoutes';
import { registerRoute } from '#/lib/utils/registerRoute';
import { settingInfoController } from '#/modules/setting/controllers/settingInfo';
import { settingInfoRoute } from '#/modules/setting/routes/settingInfo';
import type { AppEnv } from '#/types/appEnv';

export const settingRouter = new OpenAPIHono<AppEnv>();

registerRoute(settingRouter, settingInfoRoute, settingInfoController);

await autoRegisterRoutes(settingRouter, import.meta.dirname);

export const adminSettingRouter = new OpenAPIHono<AppEnv>();

await autoRegisterAdminRoutes(adminSettingRouter, import.meta.dirname);
