import type { ApiTokenSource } from '@inixiative/api-client/operation';
import type { VcrRecorder } from '@inixiative/vcr';

export const recordedToken =
  (recorder: VcrRecorder, token: ApiTokenSource): ApiTokenSource =>
  async () =>
    process.env.NODE_ENV === 'test' && recorder.mode === 'replay' ? 'vcr-replay' : token();
