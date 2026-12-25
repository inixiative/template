import { join } from 'node:path';
import { createVcrRecorder } from '@inixiative/vcr';

export const infisicalRecorder = createVcrRecorder(
  join(import.meta.dir, '../tests/fixtures/infisical'),
  {
    service: 'infisical',
    version: 'http',
  },
);
