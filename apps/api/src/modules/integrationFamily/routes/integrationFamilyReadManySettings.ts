/**
 * @atlas
 * @kind route
 * @partOf feature:integrations, feature:setting
 * @uses primitive:routeTemplates, primitive:authz
 */
import { SettingScalarSchema } from '@template/db';
import { readRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { settingListQuerySchema } from '#/modules/setting/schemas/settingSchemas';

export const integrationFamilyReadManySettingsRoute = readRoute({
  model: Modules.integrationFamily,
  submodel: Modules.setting,
  many: true,
  query: settingListQuerySchema,
  permission: 'read',
  responseSchema: SettingScalarSchema,
});
