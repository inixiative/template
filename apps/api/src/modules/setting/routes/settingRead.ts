/**
 * @atlas
 * @kind route
 * @partOf feature:setting
 * @uses primitive:routeTemplates, primitive:authz
 */
import { SettingScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';

export const settingReadRoute = readRoute({
  model: Modules.setting,
  permission: 'read',
  responseSchema: SettingScalarSchema,
});
