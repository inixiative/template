import { fetchRailwayUserToken } from './fetchRailwayUserToken';
import { railwayRecorder } from './railwayRecorder';
import { recordedToken } from './recordedToken';

export const railwayUserToken = recordedToken(railwayRecorder, fetchRailwayUserToken);
