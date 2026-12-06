import { makeBearerClient, VERCEL_API_URL } from '@inixiative/infra';
import { recordedSend } from './recordedSend';
import { vercelCliToken } from './vercelCliToken';
import { vercelRecorder } from './vercelRecorder';

export const vercelClient = makeBearerClient({
  baseUrl: VERCEL_API_URL,
  token: vercelCliToken,
  send: recordedSend(vercelRecorder),
});
