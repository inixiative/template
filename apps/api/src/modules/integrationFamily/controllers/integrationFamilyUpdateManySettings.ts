/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:setting
 * @uses feature:setting
 */
import { SettingResourceModel } from '@template/db/generated/client/enums';
import { makeController } from '#/lib/utils/makeController';
import { integrationFamilyUpdateManySettingsRoute } from '#/modules/integrationFamily/routes/integrationFamilyUpdateManySettings';
import { upsertResourceSettings } from '#/modules/setting/services/upsertResourceSettings';

export const integrationFamilyUpdateManySettingsController = makeController(
  integrationFamilyUpdateManySettingsRoute,
  async (c, respond) => {
    const saved = await upsertResourceSettings(
      c,
      SettingResourceModel.IntegrationFamily,
      c.req.valid('json'),
    );
    return respond.ok(saved);
  },
);
