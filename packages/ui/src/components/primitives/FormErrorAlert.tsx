/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Alert } from '@template/ui/components/primitives/Alert';
import type { ReactNode } from 'react';

export type FormErrorAlertProps = {
  message: string;
  detail?: string;
  action?: ReactNode;
};

export const FormErrorAlert = ({ message, detail, action }: FormErrorAlertProps) => (
  <Alert tone="destructive" className="flex items-center justify-between gap-3">
    <div>
      {message}
      {detail && <div className="mt-1 text-xs opacity-80 break-all">{detail}</div>}
    </div>
    {action}
  </Alert>
);
