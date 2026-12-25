import { join } from 'node:path';
import { createVcrRecorder } from '@inixiative/vcr';

export const vercelRecorder = createVcrRecorder(join(import.meta.dir, '../tests/fixtures/vercel'), {
  service: 'vercel',
  version: 'http',
});
