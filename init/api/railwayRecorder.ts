import { join } from 'node:path';
import { createVcrRecorder } from '@inixiative/vcr';

export const railwayRecorder = createVcrRecorder(
  join(import.meta.dir, '../tests/fixtures/railway'),
  {
    service: 'railway',
    version: 'http',
  },
);
