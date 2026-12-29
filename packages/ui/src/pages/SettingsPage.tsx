/**
 * @atlas
 * @kind page
 * @partOf primitive:ui
 * @uses primitive:shared
 */
import { Page } from '@template/ui/components';
import { SettingTreeView } from '@template/ui/components/settings/SettingTreeView';
import { useHasTenantMembership } from '@template/ui/hooks';
import { authenticatedContextToMembershipOwnerModel } from '@template/ui/lib/authenticatedContextToOwner';
import { useAppStore } from '@template/ui/store';
import type { AuthenticatedContext } from '@template/ui/store/types/tenant';

const membershipTitle = (context: AuthenticatedContext) =>
  `Your preferences in ${context.space?.name ?? context.organization?.name ?? 'this workspace'}`;

export const SettingsPage = () => {
  const context = useAppStore((state) => state.tenant.context) as AuthenticatedContext;
  const hasMembership = useHasTenantMembership(context);
  const membershipOwnerModel = authenticatedContextToMembershipOwnerModel(context);

  return (
    <Page title="Settings" description="Settings for where you are">
      <div className="max-w-2xl space-y-6">
        <SettingTreeView context={context} hideWhenEmpty={false} />
        {hasMembership && membershipOwnerModel ? (
          <SettingTreeView
            context={context}
            ownerModel={membershipOwnerModel}
            title={membershipTitle(context)}
            description="Your own settings as a member here."
          />
        ) : null}
      </div>
    </Page>
  );
};
