import type { ApiSend } from '@inixiative/api-client';
import type { VcrRecorder } from '@inixiative/vcr';
import { createVcrFetch } from '@inixiative/vcr/http';

export const recordedSend =
  (recorder: VcrRecorder): ApiSend =>
  (request) =>
    process.env.NODE_ENV === 'test' ? createVcrFetch(recorder, 'http')(request) : fetch(request);
