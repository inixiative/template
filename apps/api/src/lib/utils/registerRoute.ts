/**
 * @atlas
 * @kind utils
 * @partOf primitive:routeTemplates
 * @uses primitive:routeTemplates
 */
import type { OpenAPIHono, RouteConfig, RouteHandler } from '@hono/zod-openapi';
import { toOpenApi } from '#/lib/routeTemplates/utils';
import { deferredCreateAuthorization } from '#/lib/routeTemplates/utils/deferredCreateAuthorization';
import { isControllerForRoute } from '#/lib/utils/makeController';
import type { AppEnv } from '#/types/appEnv';

export const registerRoute = <R extends RouteConfig>(
  router: OpenAPIHono<AppEnv>,
  route: R,
  controller: RouteHandler<R, AppEnv>,
): void => {
  if (deferredCreateAuthorization(route) && !isControllerForRoute(controller, route)) {
    throw new Error(
      `Route ${route.operationId ?? `${route.method.toUpperCase()} ${route.path}`} uses deferred create authorization and must be wrapped with makeController(route, handler)`,
    );
  }
  router.openapi(toOpenApi(route), controller);
};
