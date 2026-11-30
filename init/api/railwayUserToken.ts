import { fetchRailwayCliToken } from '@inixiative/infra';
import { railwayRecorder } from './railwayRecorder';
import { recordedToken } from './recordedToken';

export const railwayUserToken = recordedToken(railwayRecorder, () => fetchRailwayCliToken());
