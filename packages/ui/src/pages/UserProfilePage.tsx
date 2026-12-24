/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses primitive:sdk
 */
import { queryOptions } from '@tanstack/react-query';
import { meRead, meReadQueryKey } from '@template/sdk';
import { Page, Skeleton } from '@template/ui/components';
import {
  AppearanceCard,
  ChangePasswordCard,
  ProfileFormCard,
  TwoFactorSecurityCard,
} from '@template/ui/components/settings';
import { apiQuery } from '@template/ui/lib/apiQuery';

const profileQuery = queryOptions({
  queryKey: meReadQueryKey(),
  queryFn: apiQuery((opts: Parameters<typeof meRead>[0]) => meRead(opts)),
});

export const UserProfilePage = () => {
  return (
    <Page title="Profile" description="Your profile, password and sign-in security">
      <div className="max-w-2xl space-y-6">
        <Skeleton query={profileQuery}>
          {(profile) => (
            <ProfileFormCard
              profile={profile?.data}
              readOnlyMessage="User profile editing coming soon"
            />
          )}
        </Skeleton>
        <AppearanceCard />
        <ChangePasswordCard />
        <TwoFactorSecurityCard />
      </div>
    </Page>
  );
};
