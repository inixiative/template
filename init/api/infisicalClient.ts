import { fetchInfisicalCliToken, INFISICAL_API_URL, makeBearerClient } from '@inixiative/infra';
import { infisicalRecorder } from './infisicalRecorder';
import { recordedSend } from './recordedSend';
import { recordedToken } from './recordedToken';

export const infisicalClient = makeBearerClient({
  baseUrl: INFISICAL_API_URL,
  token: recordedToken(infisicalRecorder, () => fetchInfisicalCliToken()),
  send: recordedSend(infisicalRecorder),
});
