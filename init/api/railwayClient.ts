import { makeBearerClient } from '@inixiative/infra';
import { RAILWAY_API_URL } from '@inixiative/infra/railway';
import { railwayRecorder } from './railwayRecorder';
import { railwayUserToken } from './railwayUserToken';
import { recordedSend } from './recordedSend';

export const railwayClient = makeBearerClient({
  baseUrl: RAILWAY_API_URL,
  token: railwayUserToken,
  send: recordedSend(railwayRecorder),
});
