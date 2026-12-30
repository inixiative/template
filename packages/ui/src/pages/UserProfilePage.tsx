/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { sdk } from '@template/sdk';
import { Page } from '@template/ui/components';
import {
  AppearanceCard,
  ChangePasswordCard,
  ProfileFormCard,
  TwoFactorSecurityCard,
} from '@template/ui/components/settings';
import { apiQueryOptions } from '@template/ui/lib/apiQueryOptions';

const profileQuery = apiQueryOptions(sdk.me.read);

export const UserProfilePage = () => {
  return (
    <Page title="Profile" description="Your profile, password and sign-in security">
      <div className="max-w-2xl space-y-6">
        <ProfileFormCard query={profileQuery} readOnlyMessage="User profile editing coming soon" />
        <AppearanceCard />
        <ChangePasswordCard />
        <TwoFactorSecurityCard />
      </div>
    </Page>
  );
};
