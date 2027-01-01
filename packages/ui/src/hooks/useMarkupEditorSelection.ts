/**
 * @atlas
 * @kind hook
 * @partOf primitive:ui
 * @uses none
 */
import { clamp } from 'es-toolkit';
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

export const useMarkupEditorSelection = ({
  value,
  disabled,
  readOnly,
  onChange,
  onSelectionChange,
  ref,
}: UseMarkupEditorSelectionOptions) => {
  const controlRef = useRef<MarkupTextControl | null>(null);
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
    const control = controlRef.current;
    if (!control?.isConnected) return;
    isRestoringSelectionRef.current = true;
    try {
      control.focus();
      control.setSelectionRange(from, to);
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

  const currentSelection = useCallback((): MarkupSelection => {
    const current = valueRef.current;
    if (pendingSelectionRef.current) {
      const from = clamp(pendingSelectionRef.current.from, 0, current.length);
      const to = clamp(pendingSelectionRef.current.to, 0, current.length);
      return { from, to, value: current };
    }
    const control = controlRef.current;
    if (control && document.activeElement === control) {
      const from = clamp(control.selectionStart ?? current.length, 0, current.length);
      const to = clamp(control.selectionEnd ?? from, 0, current.length);
      selectionRef.current = { from, to };
      return { from, to, value: current };
    }
    const from = clamp(selectionRef.current.from, 0, current.length);
    const to = clamp(selectionRef.current.to, 0, current.length);
    return { from, to, value: current };
  }, []);

  const syncSelectionFromControl = useCallback(
    (control: MarkupTextControl, currentValue: string) => {
      if (isRestoringSelectionRef.current) return;
      pendingSelectionRef.current = null;
      const from = clamp(control.selectionStart ?? currentValue.length, 0, currentValue.length);
      const to = clamp(control.selectionEnd ?? from, 0, currentValue.length);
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
      const start = clamp(from, 0, current.length);
      const end = clamp(Math.max(start, to), 0, current.length);
      const next = `${current.slice(0, start)}${text}${current.slice(end)}`;
      const caret = start + clamp(caretOffset ?? text.length, 0, text.length);
      valueRef.current = next;
      scheduleSelectionRestore(caret, caret, next === current);
      onChange(next, { commit: true });
      emitSelection({ from: caret, to: caret, value: next });
    },
    [disabled, emitSelection, onChange, readOnly, scheduleSelectionRestore],
  );

  const insertAtSelection = useCallback(
    (text: string, caretOffset?: number) => {
      const { from, to } = currentSelection();
      replaceRange(from, to, text, caretOffset);
    },
    [currentSelection, replaceRange],
  );

  const wrapSelection = useCallback(
    (before: string, after: string, emptyPlaceholder?: string) => {
      if (disabled || readOnly) return;
      const { from, to, value: current } = currentSelection();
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
    [currentSelection, disabled, emitSelection, onChange, readOnly, scheduleSelectionRestore],
  );

  const focus = useCallback(() => {
    controlRef.current?.focus();
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      currentSelection,
      replaceRange,
      insertAtSelection,
      wrapSelection,
      focus,
    }),
    [currentSelection, focus, insertAtSelection, replaceRange, wrapSelection],
  );

  const handleChange = (event: ChangeEvent<MarkupTextControl>) => {
    const next = event.currentTarget.value;
    valueRef.current = next;
    onChange(next);
    syncSelectionFromControl(event.currentTarget, next);
  };

  const syncSelectionFromEvent = (event: SyntheticEvent<MarkupTextControl>) =>
    syncSelectionFromControl(event.currentTarget, valueRef.current);

  const assignControlRef = (control: MarkupTextControl | null) => {
    controlRef.current = control;
  };

  return { assignControlRef, handleChange, syncSelectionFromEvent, wrapSelection };
};
