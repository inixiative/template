import { fetchVercelCliToken } from '@inixiative/infra';
import { recordedToken } from './recordedToken';
import { vercelRecorder } from './vercelRecorder';

export const vercelCliToken = recordedToken(vercelRecorder, () => fetchVercelCliToken());
