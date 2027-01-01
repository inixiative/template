/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { Input } from '@template/ui/components/primitives/Input';
import {
  type MarkupEditorHandle,
  type MarkupSelection,
  type MarkupTextControl,
  useMarkupEditorSelection,
} from '@template/ui/hooks/useMarkupEditorSelection';
import { MarkupFormat } from '@template/ui/lib/markup/markupFormat';
import { markupPaletteAt } from '@template/ui/lib/markup/markupPalette';
import { cn } from '@template/ui/lib/utils';
import type { FocusEvent, KeyboardEvent, MouseEvent, Ref } from 'react';

export type { MarkupEditorHandle, MarkupSelection };
export { MarkupFormat };

export const MARKUP_TEXTAREA_CLASS =
  'min-h-[16rem] w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export type MarkupEditorProps = {
  format?: MarkupFormat;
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
  const {
    assignControlRef,
    currentSelection,
    handleChange,
    syncSelectionFromEvent,
    wrapSelection,
  } = useMarkupEditorSelection({
    value,
    disabled,
    readOnly,
    onChange,
    onSelectionChange,
    ref,
  });

  const handleKeyDown = (event: KeyboardEvent<MarkupTextControl>) => {
    if (disabled || readOnly) return;
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    const key = event.key.toLowerCase();
    const mark = markupPaletteAt(format, currentSelection()).inlineMarks.find(
      (entry) => entry.shortcutKey === key,
    );
    if (!mark) return;
    event.preventDefault();
    wrapSelection(mark.before, mark.after, mark.emptyPlaceholder);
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
    onSelect: syncSelectionFromEvent,
    onClick: (event: MouseEvent<MarkupTextControl>) => syncSelectionFromEvent(event),
    onKeyUp: (event: KeyboardEvent<MarkupTextControl>) => syncSelectionFromEvent(event),
    onFocus: (event: FocusEvent<MarkupTextControl>) => {
      syncSelectionFromEvent(event);
      onFocus?.();
    },
    onBlur,
  };

  if (multiline) {
    return (
      <textarea
        ref={assignControlRef}
        className={cn(MARKUP_TEXTAREA_CLASS, className)}
        {...sharedProps}
      />
    );
  }

  return <Input ref={assignControlRef} type="text" className={className} {...sharedProps} />;
};
