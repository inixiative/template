/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { Button } from '@template/ui/components/primitives/Button';
import { cn } from '@template/ui/lib/utils';
import { Fragment, useState } from 'react';

export type EditorPaletteItem = {
  id: string;
  label: string;
  glyph?: string;
  icon?: string;
  contextual?: boolean;
  active?: boolean;
  disabled?: boolean;
  onSelect: () => void;
};

export type EditorPaletteGroup = {
  id: string;
  label?: string;
  items: readonly EditorPaletteItem[];
};

export type EditorPaletteProps = {
  groups: readonly EditorPaletteGroup[];
  contextLabel?: string;
  title?: string;
  disabled?: boolean;
  defaultCollapsed?: boolean;
  collapsible?: boolean;
  'aria-label'?: string;
  className?: string;
};

export const EditorPalette = ({
  groups,
  contextLabel,
  title = 'Insert',
  disabled = false,
  defaultCollapsed = false,
  collapsible = true,
  'aria-label': ariaLabel = 'Insert palette',
  className,
}: EditorPaletteProps) => {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const visibleGroups = groups.filter((group) => group.items.length > 0);

  if (visibleGroups.length === 0 && !contextLabel) return null;

  return (
    <section
      data-slot="editor-palette"
      aria-label={ariaLabel}
      className={cn('flex flex-col gap-2 bg-background px-4 py-2.5', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </span>
          {contextLabel ? (
            <span
              data-slot="editor-palette-context"
              className="truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
            >
              {contextLabel}
            </span>
          ) : null}
        </div>
        {collapsible && visibleGroups.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={!isCollapsed}
            className="h-6 px-2 text-xs text-muted-foreground"
            onClick={() => setIsCollapsed((prev) => !prev)}
          >
            {isCollapsed ? 'Show palette' : 'Hide palette'}
          </Button>
        ) : null}
      </div>

      {!isCollapsed && visibleGroups.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {visibleGroups.map((group, groupIndex) => (
            <Fragment key={group.id}>
              {groupIndex > 0 ? (
                <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
              ) : null}
              <fieldset
                aria-label={group.label ?? group.id}
                className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0"
              >
                {group.items.map((item) => (
                  <Button
                    key={item.id}
                    type="button"
                    variant={item.active ? 'secondary' : 'outline'}
                    size="sm"
                    disabled={disabled || item.disabled}
                    aria-pressed={item.active || undefined}
                    className={cn(
                      'h-7 gap-1.5 px-2.5 text-xs',
                      item.contextual && 'border-dashed border-primary',
                    )}
                    onClick={item.onSelect}
                  >
                    {item.icon ? (
                      <Icon icon={item.icon} className="h-3.5 w-3.5 text-muted-foreground" />
                    ) : null}
                    {item.glyph ? (
                      <span
                        aria-hidden="true"
                        className="font-mono text-[11px] text-muted-foreground"
                      >
                        {item.glyph}
                      </span>
                    ) : null}
                    <span>{item.label}</span>
                  </Button>
                ))}
              </fieldset>
            </Fragment>
          ))}
        </div>
      ) : null}
    </section>
  );
};
