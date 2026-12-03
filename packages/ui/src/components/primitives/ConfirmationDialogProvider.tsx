/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import {
  ConfirmationContext,
  type ConfirmationOptions,
} from '@template/ui/components/primitives/ConfirmationContext';
import { ConfirmationDialog } from '@template/ui/components/primitives/ConfirmationDialog';
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';

export const ConfirmationDialogProvider = ({ children }: { children: ReactNode }) => {
  const [options, setOptions] = useState<ConfirmationOptions | null>(null);
  const resolveRef = useRef<((isConfirmed: boolean) => void) | null>(null);

  const confirm = useCallback((next: ConfirmationOptions) => {
    resolveRef.current?.(false);
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
    });
  }, []);

  const settle = (isConfirmed: boolean) => {
    resolveRef.current?.(isConfirmed);
    resolveRef.current = null;
    setOptions(null);
  };

  const state = useMemo(() => ({ confirm }), [confirm]);

  return (
    <ConfirmationContext.Provider value={state}>
      {children}
      {options ? (
        <ConfirmationDialog
          open
          title={options.title}
          description={options.description}
          confirmText={options.confirmText}
          cancelText={options.cancelText}
          variant={options.variant}
          size={options.size}
          onConfirm={() => settle(true)}
          onClose={() => settle(false)}
        >
          {options.children}
        </ConfirmationDialog>
      ) : null}
    </ConfirmationContext.Provider>
  );
};
