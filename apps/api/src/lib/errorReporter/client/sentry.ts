/**
 * @atlas
 * @kind client
 * @partOf infrastructure:observability
 * @uses none
 */
import * as Sentry from '@sentry/bun';
import type { ErrorReporter } from '#/lib/errorReporter/types';

const withoutPersonalData = { deny: ['forwarded', '-ip', 'remote-', 'via', '-user', 'email'] };

// why: Sentry 11 sends every category left unset, and `satisfies` makes a new one a type error.
const dataCollection = {
  userInfo: false,
  cookies: withoutPersonalData,
  httpHeaders: { request: withoutPersonalData, response: withoutPersonalData },
  httpBodies: [],
  urlQueryParams: withoutPersonalData,
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  graphQL: { document: true, variables: false },
  frameContextLines: 7,
  stackFrameVariables: false,
  mcp: { inputs: false, outputs: false },
} satisfies Sentry.ExhaustiveDataCollection;

export const createSentryReporter = (dsn: string): ErrorReporter => {
  Sentry.init({ dsn, dataCollection, tracePropagationTargets: [] });
  return {
    captureException: (err, context) => {
      Sentry.captureException(err, { extra: context?.extra });
    },
  };
};
