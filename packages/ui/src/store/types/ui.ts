/**
 * @atlas
 * @kind type, store
 * @partOf primitive:ui
 * @uses none
 */
import type { ReactElement } from 'react';

export type PendingConfirmation = {
  confirmation: ReactElement;
  askedAt: number;
  answer: (isConfirmed: boolean) => void;
};

export type Theme = 'light' | 'dark' | 'system';

export type UISlice = {
  ui: {
    theme: Theme;
    projectName: string;
    appName: string;
    shortName: string;
    logo: string;
    description: string;
    pendingConfirmation: PendingConfirmation | null;
    setTheme: (theme: Theme) => void;
    confirm: (confirmation: ReactElement) => Promise<boolean>;
    answerConfirmation: (isConfirmed: boolean) => void;
  };
};
