/**
 * @atlas
 * @kind route
 * @partOf feature:auth
 * @uses primitive:routeTemplates
 */

import { TokenAction } from '@template/permissions/client';
import { deleteRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const tokenDeleteRoute = deleteRoute({
  model: Modules.token,
  permission: TokenAction.delete,
});
