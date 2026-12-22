import { OpenAPIHono } from '@hono/zod-openapi';
import { registerRoute } from '#/lib/utils/registerRoute';
import { cronJobCreateController } from '#/modules/admin/cronJob/controllers/cronJobCreate';
import { cronJobDeleteController } from '#/modules/admin/cronJob/controllers/cronJobDelete';
import { cronJobReadController } from '#/modules/admin/cronJob/controllers/cronJobRead';
import { cronJobReadManyController } from '#/modules/admin/cronJob/controllers/cronJobReadMany';
import { cronJobTriggerController } from '#/modules/admin/cronJob/controllers/cronJobTrigger';
import { cronJobUpdateController } from '#/modules/admin/cronJob/controllers/cronJobUpdate';
import { cronJobCreateRoute } from '#/modules/admin/cronJob/routes/cronJobCreate';
import { cronJobDeleteRoute } from '#/modules/admin/cronJob/routes/cronJobDelete';
import { cronJobReadRoute } from '#/modules/admin/cronJob/routes/cronJobRead';
import { cronJobReadManyRoute } from '#/modules/admin/cronJob/routes/cronJobReadMany';
import { cronJobTriggerRoute } from '#/modules/admin/cronJob/routes/cronJobTrigger';
import { cronJobUpdateRoute } from '#/modules/admin/cronJob/routes/cronJobUpdate';
import type { AppEnv } from '#/types/appEnv';

export const adminCronJobRouter = new OpenAPIHono<AppEnv>();

registerRoute(adminCronJobRouter, cronJobReadManyRoute, cronJobReadManyController);
registerRoute(adminCronJobRouter, cronJobCreateRoute, cronJobCreateController);
registerRoute(adminCronJobRouter, cronJobReadRoute, cronJobReadController);
registerRoute(adminCronJobRouter, cronJobUpdateRoute, cronJobUpdateController);
registerRoute(adminCronJobRouter, cronJobDeleteRoute, cronJobDeleteController);
registerRoute(adminCronJobRouter, cronJobTriggerRoute, cronJobTriggerController);
