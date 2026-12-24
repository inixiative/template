/**
 * @atlas
 * @kind factory
 * @partOf primitive:ui
 * @uses primitive:testFactories
 */
import { buildUser } from '@template/db/test';
import { baseRecordFields } from '@template/ui/test/baseRecordFields';
import { pick } from 'es-toolkit';

export const buildUserProfile = async (name: string) => {
  const { entity } = await buildUser({ name, image: null, twoFactorEnabled: false });
  return pick(entity.__serialize(), [
    ...baseRecordFields,
    'name',
    'email',
    'displayName',
    'image',
    'emailVerified',
    'platformRole',
    'lastLoginAt',
    'twoFactorEnabled',
  ]);
};
