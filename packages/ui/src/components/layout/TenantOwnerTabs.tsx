/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { type Tab, Tabs, tabElementId } from '@template/ui/components/primitives/Tabs';
import { type ReactNode, useEffect, useState } from 'react';

export type TenantOwnerTab = 'tenant' | 'member';

export type TenantOwnerTabsProps = {
  tenantLabel: string;
  memberLabel: string;
  hasMembership: boolean;
  activeTabOverride?: TenantOwnerTab | null;
  activeTabOverrideKey?: string;
  renderTenant: () => ReactNode;
  renderMember: () => ReactNode;
};

export const TenantOwnerTabs = ({
  tenantLabel,
  memberLabel,
  hasMembership,
  activeTabOverride,
  activeTabOverrideKey,
  renderTenant,
  renderMember,
}: TenantOwnerTabsProps) => {
  const [activeTab, setActiveTab] = useState<TenantOwnerTab>(() => activeTabOverride ?? 'tenant');

  useEffect(() => {
    void activeTabOverrideKey;
    if (activeTabOverride) setActiveTab(activeTabOverride);
  }, [activeTabOverride, activeTabOverrideKey]);

  if (!hasMembership) return renderTenant();

  const tabs: Tab[] = [
    { id: 'tenant', label: tenantLabel },
    { id: 'member', label: memberLabel },
  ];

  return (
    <div className="space-y-4">
      <Tabs
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(tabId) => setActiveTab(tabId as TenantOwnerTab)}
      />
      <div key={activeTab} role="tabpanel" aria-labelledby={tabElementId(activeTab)}>
        {activeTab === 'member' ? renderMember() : renderTenant()}
      </div>
    </div>
  );
};
