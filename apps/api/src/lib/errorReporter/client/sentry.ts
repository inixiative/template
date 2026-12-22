/**
 * @atlas
 * @kind client
 * @partOf infrastructure:observability
 * @uses none
 */
import * as Sentry from '@sentry/bun';
import type { ErrorReporter } from '#/lib/errorReporter/types';

const withoutPersonalData = { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] };

// why: unset, Sentry 11 also sends request bodies, user info, query data and job payloads.
const dataCollection: Sentry.BunOptions['dataCollection'] = {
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
};

export const createSentryReporter = (dsn: string): ErrorReporter => {
  Sentry.init({ dsn, dataCollection });
  return {
    captureException: (err, context) => {
      Sentry.captureException(err, { extra: context?.extra });
    },
  };
};
