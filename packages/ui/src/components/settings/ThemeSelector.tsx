/**
 * @atlas
 * @kind component, componentSection
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { cn } from '@template/ui/lib/utils';
import { useAppStore } from '@template/ui/store';
import type { Theme } from '@template/ui/store/types/ui';

export type ThemeSelectorProps = Record<string, never>;

const options: { value: Theme; label: string; icon: string }[] = [
  { value: 'light', label: 'Light', icon: 'lucide:sun' },
  { value: 'dark', label: 'Dark', icon: 'lucide:moon' },
  { value: 'system', label: 'System', icon: 'lucide:monitor' },
];

export const ThemeSelector = () => {
  const theme = useAppStore((state) => state.ui.theme);
  const setTheme = useAppStore((state) => state.ui.setTheme);

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">Theme</legend>
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={theme === option.value}
            onClick={() => setTheme(option.value)}
            className={cn(
              'flex h-9 items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors',
              theme === option.value
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon icon={option.icon} className="h-4 w-4" />
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
};
