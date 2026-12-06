import { makePlanetScaleClient } from '@inixiative/infra';
import { fetchSecretOrThrow } from './fetchSecretOrThrow';
import { planetscaleRecorder } from './planetscaleRecorder';
import { recordedSend } from './recordedSend';
import { recordedToken } from './recordedToken';

export const makePlanetScaleServiceClient = async (infisicalProjectId: string) => {
  const root = { projectId: infisicalProjectId, environment: 'root' };
  const serviceTokenId = await fetchSecretOrThrow('PLANETSCALE_TOKEN_ID', root);
  return makePlanetScaleClient(
    recordedToken(planetscaleRecorder, () => fetchSecretOrThrow('PLANETSCALE_TOKEN', root)),
    { serviceTokenId, send: recordedSend(planetscaleRecorder) },
  );
};
