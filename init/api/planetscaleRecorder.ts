import { join } from 'node:path';
import { createVcrRecorder } from '@inixiative/vcr';

export const planetscaleRecorder = createVcrRecorder(
  join(import.meta.dir, '../tests/fixtures/planetscale'),
  {
    service: 'planetscale',
    version: 'http',
  },
);
