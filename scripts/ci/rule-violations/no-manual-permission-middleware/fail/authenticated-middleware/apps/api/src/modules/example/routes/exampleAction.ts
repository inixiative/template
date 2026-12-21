import { actionRoute } from '#/lib/routeTemplates';
import { validateAuthenticatedMiddleware } from '#/middleware/auth/validateAuthenticatedMiddleware';
import { Modules } from '#/modules/modules';

export const exampleActionRoute = actionRoute({
  model: Modules.user,
  action: 'ping',
  skipId: true,
  public: true,
  middleware: [validateAuthenticatedMiddleware],
});
