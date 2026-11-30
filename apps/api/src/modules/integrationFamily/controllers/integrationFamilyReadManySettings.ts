/**
 * @atlas
 * @kind controller
 * @partOf feature:integrations, feature:setting
 * @uses feature:setting
 */
import { SettingResourceModel } from '@template/db/generated/client/enums';
import { makeController } from '#/lib/utils/makeController';
import { integrationFamilyReadManySettingsRoute } from '#/modules/integrationFamily/routes/integrationFamilyReadManySettings';
import { readResourceSettings } from '#/modules/setting/services/readResourceSettings';

export const integrationFamilyReadManySettingsController = makeController(
  integrationFamilyReadManySettingsRoute,
  async (c, respond) => {
    const settings = await readResourceSettings(
      c,
      SettingResourceModel.IntegrationFamily,
      c.req.valid('query'),
    );
    return respond.ok(settings);
  },
);
