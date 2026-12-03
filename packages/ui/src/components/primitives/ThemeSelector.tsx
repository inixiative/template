/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { ToggleGroup, ToggleGroupItem } from '@template/ui/components/primitives/ToggleGroup';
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
      <ToggleGroup aria-label="Theme" width="full" value={theme} onValueChange={setTheme}>
        {options.map((option) => (
          <ToggleGroupItem key={option.value} value={option.value}>
            <Icon icon={option.icon} className="h-4 w-4" />
            {option.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </fieldset>
  );
};
