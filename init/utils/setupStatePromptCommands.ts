import type { Command } from './prompts';

export type SetupState = 'new' | 'stale' | 'incomplete' | 'complete';

export const SETUP_STATE_PROMPT_COMMANDS: Record<SetupState, readonly Command[]> = {
  new: ['enter', 'cancel'],
  stale: ['enter', 'cancel'],
  incomplete: ['enter', 'restart', 'cancel'],
  complete: ['enter', 'restart'],
};
