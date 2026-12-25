/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { type Tab, Tabs } from '@template/ui/components/primitives/Tabs';
import { useState } from 'react';

export type SettingsTab = Tab;

export type SettingsLayoutProps = {
  title: string;
  description?: string;
  tabs: SettingsTab[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  children: React.ReactNode;
};

export const SettingsLayout = ({
  title,
  description,
  tabs,
  activeTab: controlledActiveTab,
  onTabChange,
  children,
}: SettingsLayoutProps) => {
  const [internalActiveTab, setInternalActiveTab] = useState(tabs[0]?.id || '');
  const activeTab = controlledActiveTab ?? internalActiveTab;

  const handleTabChange = (tabId: string) => {
    if (onTabChange) {
      onTabChange(tabId);
    } else {
      setInternalActiveTab(tabId);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="border-b bg-background">
        <div className="mx-auto w-full max-w-6xl space-y-1.5 px-6 pt-8 lg:px-10 lg:pt-10">
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
        </div>
        <div className="mx-auto w-full max-w-6xl px-6 pt-6 lg:px-10">
          <Tabs
            tabs={tabs}
            activeTab={activeTab}
            onTabChange={handleTabChange}
            className="border-b-0"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-6xl px-6 py-8 lg:px-10 lg:py-10">{children}</div>
      </div>
    </div>
  );
};
