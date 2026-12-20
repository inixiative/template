/**
 * @atlas
 * @kind route
 * @partOf feature:tenancy, feature:setting
 * @uses primitive:routeTemplates
 */
import { SettingScalarSchema } from '@template/db';
import { updateRoute } from '#/lib/routeTemplates';
import { Modules } from '#/modules/modules';
import { settingUpsertItemSchema } from '#/modules/setting/schemas/settingSchemas';

export const organizationUserUpdateManySettingsRoute = updateRoute({
  model: Modules.organizationUser,
  submodel: Modules.setting,
  many: true,
  selfAuthorized: 'organizationUserUpdateManySettings',
  bodySchema: settingUpsertItemSchema,
  responseSchema: SettingScalarSchema,
  description:
    'Atomically creates or updates a batch of settings for this organization membership.',
});
