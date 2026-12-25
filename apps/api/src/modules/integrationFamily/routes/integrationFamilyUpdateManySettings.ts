/**
 * @atlas
 * @kind route
 * @partOf feature:integrations, feature:setting
 * @uses primitive:routeTemplates
 */
import { SettingScalarSchema } from '@template/db';
import { updateRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { settingUpsertItemSchema } from '#/modules/setting/schemas/settingSchemas';

export const integrationFamilyUpdateManySettingsRoute = updateRoute({
  model: Modules.integrationFamily,
  submodel: Modules.setting,
  many: true,
  selfAuthorized: 'integrationFamilyUpdateManySettings',
  bodySchema: settingUpsertItemSchema,
  responseSchema: SettingScalarSchema,
  description: 'Atomically creates or updates a batch of settings for this integration family.',
});
