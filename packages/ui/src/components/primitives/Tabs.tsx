/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { cn } from '@template/ui/lib/utils';
import type * as React from 'react';

export type Tab = {
  id: string;
  label: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
};

export type TabsProps = {
  tabs: Tab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  className?: string;
};

// The tab strip; the caller renders the active panel as role="tabpanel" with aria-labelledby={tabElementId(id)}.
export const tabElementId = (tabId: string) => `tab-${tabId}`;

export const Tabs = ({ tabs, activeTab, onTabChange, className }: TabsProps) => (
  <div role="tablist" className={cn('flex gap-6 border-b', className)}>
    {tabs.map((tab) => {
      const Icon = tab.icon;
      const isActive = activeTab === tab.id;
      return (
        <button
          key={tab.id}
          id={tabElementId(tab.id)}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onTabChange(tab.id)}
          className={cn(
            '-mb-px flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-medium transition-colors',
            isActive
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {Icon && <Icon className="h-4 w-4" />}
          {tab.label}
        </button>
      );
    })}
  </div>
);
