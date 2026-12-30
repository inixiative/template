/**
 * @atlas
 * @kind service
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { apiMutation } from '@template/ui/lib/apiMutation';

export type ChangePasswordInput = { currentPassword: string; newPassword: string };

export const changePassword = async (body: ChangePasswordInput) => {
  const { data } = await apiMutation(sdk.me.changePassword)({ body });
  return data;
};
