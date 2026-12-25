import { fetchPlanetScaleCliToken, makePlanetScaleClient } from '@inixiative/infra';
import { planetscaleRecorder } from './planetscaleRecorder';
import { recordedSend } from './recordedSend';
import { recordedToken } from './recordedToken';

export const planetscaleCliClient = makePlanetScaleClient(
  recordedToken(planetscaleRecorder, fetchPlanetScaleCliToken),
  { send: recordedSend(planetscaleRecorder) },
);
