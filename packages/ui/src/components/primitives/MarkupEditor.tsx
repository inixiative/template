/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import { cn } from '@template/ui/lib/utils';
import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type Ref,
  type SyntheticEvent,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';

type TextControl = HTMLTextAreaElement | HTMLInputElement;

export type MarkupFormat = 'mjml' | 'html' | 'markdown' | 'text';
export type MarkupSelection = { from: number; to: number; value: string };
export type MarkupShortcut = {
  key: string;
  before: string;
  after: string;
  emptyPlaceholder?: string;
};
export type MarkupEditorHandle = {
  currentSelection: () => MarkupSelection;
  replaceRange: (from: number, to: number, text: string, caretOffset?: number) => void;
  insertAtSelection: (text: string, caretOffset?: number) => void;
  wrapSelection: (before: string, after: string, emptyPlaceholder?: string) => void;
  focus: () => void;
};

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

const clampOffset = (offset: number, length: number): number =>
  Math.max(0, Math.min(offset, length));

export const MarkupEditor = ({
  format = 'text',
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
  const elementRef = useRef<TextControl | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const selectionRef = useRef({ from: value.length, to: value.length });
  const pendingSelectionRef = useRef<{ from: number; to: number } | null>(null);
  const isRestoringSelectionRef = useRef(false);
  const lastEmittedSelectionRef = useRef<MarkupSelection | null>(null);

  const emitSelection = useCallback(
    (next: MarkupSelection) => {
      const prev = lastEmittedSelectionRef.current;
      if (prev && prev.from === next.from && prev.to === next.to && prev.value === next.value) {
        return;
      }
      lastEmittedSelectionRef.current = next;
      onSelectionChange?.(next);
    },
    [onSelectionChange],
  );

  const focusAndSetSelection = useCallback((from: number, to: number) => {
    const node = elementRef.current;
    if (!node?.isConnected) return;
    isRestoringSelectionRef.current = true;
    try {
      node.focus();
      node.setSelectionRange(from, to);
    } finally {
      isRestoringSelectionRef.current = false;
    }
  }, []);

  useLayoutEffect(() => {
    const pending = pendingSelectionRef.current;
    if (!pending) return;
    pendingSelectionRef.current = null;
    focusAndSetSelection(pending.from, pending.to);
  });

  const readSelection = useCallback((): MarkupSelection => {
    const current = valueRef.current;
    if (pendingSelectionRef.current) {
      const from = clampOffset(pendingSelectionRef.current.from, current.length);
      const to = clampOffset(pendingSelectionRef.current.to, current.length);
      return { from, to, value: current };
    }
    const node = elementRef.current;
    if (node && document.activeElement === node) {
      const from = clampOffset(node.selectionStart ?? current.length, current.length);
      const to = clampOffset(node.selectionEnd ?? from, current.length);
      selectionRef.current = { from, to };
      return { from, to, value: current };
    }
    const from = clampOffset(selectionRef.current.from, current.length);
    const to = clampOffset(selectionRef.current.to, current.length);
    return { from, to, value: current };
  }, []);

  const syncSelectionFromNode = useCallback(
    (node: TextControl, currentValue: string) => {
      if (isRestoringSelectionRef.current) return;
      pendingSelectionRef.current = null;
      const from = clampOffset(node.selectionStart ?? currentValue.length, currentValue.length);
      const to = clampOffset(node.selectionEnd ?? from, currentValue.length);
      selectionRef.current = { from, to };
      emitSelection({ from, to, value: currentValue });
    },
    [emitSelection],
  );

  const scheduleSelectionRestore = useCallback(
    (from: number, to: number, unchanged: boolean) => {
      selectionRef.current = { from, to };
      if (unchanged) {
        pendingSelectionRef.current = null;
        focusAndSetSelection(from, to);
        return;
      }
      pendingSelectionRef.current = { from, to };
    },
    [focusAndSetSelection],
  );

  const replaceRange = useCallback(
    (from: number, to: number, text: string, caretOffset?: number) => {
      if (disabled || readOnly) return;
      const current = valueRef.current;
      const start = clampOffset(from, current.length);
      const end = clampOffset(Math.max(start, to), current.length);
      const next = `${current.slice(0, start)}${text}${current.slice(end)}`;
      const caret = start + clampOffset(caretOffset ?? text.length, text.length);
      valueRef.current = next;
      scheduleSelectionRestore(caret, caret, next === current);
      onChange(next, { commit: true });
      emitSelection({ from: caret, to: caret, value: next });
    },
    [disabled, emitSelection, onChange, readOnly, scheduleSelectionRestore],
  );

  const insertAtSelection = useCallback(
    (text: string, caretOffset?: number) => {
      const { from, to } = readSelection();
      replaceRange(from, to, text, caretOffset);
    },
    [readSelection, replaceRange],
  );

  const wrapSelection = useCallback(
    (before: string, after: string, emptyPlaceholder?: string) => {
      if (disabled || readOnly) return;
      const { from, to, value: current } = readSelection();
      const selected = current.slice(from, to);
      const inner = selected.length > 0 ? selected : (emptyPlaceholder ?? '');
      const next = `${current.slice(0, from)}${before}${inner}${after}${current.slice(to)}`;
      const nextFrom = from + before.length;
      const nextTo = nextFrom + inner.length;
      valueRef.current = next;
      scheduleSelectionRestore(nextFrom, nextTo, next === current);
      onChange(next, { commit: true });
      emitSelection({ from: nextFrom, to: nextTo, value: next });
    },
    [disabled, emitSelection, onChange, readOnly, readSelection, scheduleSelectionRestore],
  );

  const focus = useCallback(() => {
    elementRef.current?.focus();
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      currentSelection: readSelection,
      replaceRange,
      insertAtSelection,
      wrapSelection,
      focus,
    }),
    [focus, insertAtSelection, readSelection, replaceRange, wrapSelection],
  );

  const handleChange = (event: ChangeEvent<TextControl>) => {
    const next = event.currentTarget.value;
    valueRef.current = next;
    onChange(next);
    syncSelectionFromNode(event.currentTarget, next);
  };

  const handleKeyDown = (event: KeyboardEvent<TextControl>) => {
    if (disabled || readOnly) return;
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    const shortcut = shortcuts.find((entry) => entry.key === event.key.toLowerCase());
    if (!shortcut) return;
    event.preventDefault();
    wrapSelection(shortcut.before, shortcut.after, shortcut.emptyPlaceholder);
  };

  const syncFromEvent = (event: SyntheticEvent<TextControl>) =>
    syncSelectionFromNode(event.currentTarget, valueRef.current);

  const sharedProps = {
    id,
    name,
    value,
    placeholder,
    disabled,
    readOnly,
    spellCheck: spellCheck ?? (format === 'text' || format === 'markdown'),
    'aria-label': ariaLabel,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
    'data-slot': 'markup-editor',
    'data-format': format,
    onChange: handleChange,
    onKeyDown: handleKeyDown,
    onSelect: syncFromEvent,
    onClick: (event: MouseEvent<TextControl>) => syncFromEvent(event),
    onKeyUp: (event: KeyboardEvent<TextControl>) => syncFromEvent(event),
    onFocus: (event: FocusEvent<TextControl>) => {
      syncFromEvent(event);
      onFocus?.();
    },
    onBlur,
  };

  const assignElementRef = (node: TextControl | null) => {
    elementRef.current = node;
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
