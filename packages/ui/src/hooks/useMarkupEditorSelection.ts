/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import {
  type ChangeEvent,
  type Ref,
  type SyntheticEvent,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from 'react';

export type MarkupTextControl = HTMLTextAreaElement | HTMLInputElement;

export type MarkupSelection = { from: number; to: number; value: string };

export type MarkupEditorHandle = {
  currentSelection: () => MarkupSelection;
  replaceRange: (from: number, to: number, text: string, caretOffset?: number) => void;
  insertAtSelection: (text: string, caretOffset?: number) => void;
  wrapSelection: (before: string, after: string, emptyPlaceholder?: string) => void;
  focus: () => void;
};

export type UseMarkupEditorSelectionOptions = {
  value: string;
  disabled: boolean;
  readOnly: boolean;
  onChange: (next: string, options?: { commit?: boolean }) => void;
  onSelectionChange?: (selection: MarkupSelection) => void;
  ref?: Ref<MarkupEditorHandle>;
};

const clampOffset = (offset: number, length: number): number =>
  Math.max(0, Math.min(offset, length));

export const useMarkupEditorSelection = ({
  value,
  disabled,
  readOnly,
  onChange,
  onSelectionChange,
  ref,
}: UseMarkupEditorSelectionOptions) => {
  const elementRef = useRef<MarkupTextControl | null>(null);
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
    (node: MarkupTextControl, currentValue: string) => {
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

  const handleChange = (event: ChangeEvent<MarkupTextControl>) => {
    const next = event.currentTarget.value;
    valueRef.current = next;
    onChange(next);
    syncSelectionFromNode(event.currentTarget, next);
  };

  const syncFromEvent = (event: SyntheticEvent<MarkupTextControl>) =>
    syncSelectionFromNode(event.currentTarget, valueRef.current);

  const assignElementRef = (node: MarkupTextControl | null) => {
    elementRef.current = node;
  };

  return { assignElementRef, handleChange, syncFromEvent, wrapSelection };
};
