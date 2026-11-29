import { makeBearerClient } from '@inixiative/infra';
import { RAILWAY_API_URL } from '@inixiative/infra/railway';
import { fetchRailwayUserToken } from './fetchRailwayUserToken';
import { railwayRecorder } from './railwayRecorder';
import { recordedSend } from './recordedSend';
import { recordedToken } from './recordedToken';

export const railwayClient = makeBearerClient({
  baseUrl: RAILWAY_API_URL,
  token: recordedToken(railwayRecorder, fetchRailwayUserToken),
  send: recordedSend(railwayRecorder),
});
