/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import {
  type MarkupEditorHandle,
  type MarkupSelection,
  type MarkupTextControl,
  useMarkupEditorSelection,
} from '@template/ui/hooks/useMarkupEditorSelection';
import { MarkupFormat, type MarkupShortcut } from '@template/ui/lib/markup/markupFormat';
import { cn } from '@template/ui/lib/utils';
import type { FocusEvent, KeyboardEvent, MouseEvent, Ref } from 'react';

export type { MarkupEditorHandle, MarkupSelection, MarkupShortcut };
export { MarkupFormat };

const FIELD_CLASS =
  'w-full rounded-md border border-input bg-background px-3 py-2 ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const MULTILINE_CLASS = `${FIELD_CLASS} min-h-[16rem] font-mono text-xs`;
const SINGLELINE_CLASS = `${FIELD_CLASS} flex h-10 text-sm`;

export type MarkupEditorProps = {
  format?: MarkupFormat;
  shortcuts?: readonly MarkupShortcut[];
  multiline?: boolean;
  value: string;
  onChange: (next: string, options?: { commit?: boolean }) => void;
  onSelectionChange?: (selection: MarkupSelection) => void;
  id?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  spellCheck?: boolean;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  ref?: Ref<MarkupEditorHandle>;
};

export const MarkupEditor = ({
  format = MarkupFormat.plainText,
  shortcuts = [],
  multiline = true,
  value,
  onChange,
  onSelectionChange,
  id,
  name,
  placeholder,
  disabled = false,
  readOnly = false,
  spellCheck,
  className,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  onFocus,
  onBlur,
  ref,
}: MarkupEditorProps) => {
  const { assignElementRef, handleChange, syncFromEvent, wrapSelection } = useMarkupEditorSelection(
    {
      value,
      disabled,
      readOnly,
      onChange,
      onSelectionChange,
      ref,
    },
  );

  const handleKeyDown = (event: KeyboardEvent<MarkupTextControl>) => {
    if (disabled || readOnly) return;
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    const shortcut = shortcuts.find((entry) => entry.key === event.key.toLowerCase());
    if (!shortcut) return;
    event.preventDefault();
    wrapSelection(shortcut.before, shortcut.after, shortcut.emptyPlaceholder);
  };

  const sharedProps = {
    id,
    name,
    value,
    placeholder,
    disabled,
    readOnly,
    spellCheck:
      spellCheck ?? (format === MarkupFormat.plainText || format === MarkupFormat.markdown),
    'aria-label': ariaLabel,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
    'data-slot': 'markup-editor',
    'data-format': format,
    onChange: handleChange,
    onKeyDown: handleKeyDown,
    onSelect: syncFromEvent,
    onClick: (event: MouseEvent<MarkupTextControl>) => syncFromEvent(event),
    onKeyUp: (event: KeyboardEvent<MarkupTextControl>) => syncFromEvent(event),
    onFocus: (event: FocusEvent<MarkupTextControl>) => {
      syncFromEvent(event);
      onFocus?.();
    },
    onBlur,
  };

  if (multiline) {
    return (
      <textarea
        ref={assignElementRef}
        className={cn(MULTILINE_CLASS, className)}
        {...sharedProps}
      />
    );
  }

  return (
    <input
      ref={assignElementRef}
      type="text"
      className={cn(SINGLELINE_CLASS, className)}
      {...sharedProps}
    />
  );
};
