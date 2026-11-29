import { afterEach, expect, test } from 'bun:test';
import { ApiError } from '@inixiative/api-client';
import { infisicalRecorder } from '../infisicalRecorder';
import { setSecretAsync } from '../setSecretAsync';

afterEach(() => infisicalRecorder.clearQueues());

test('a refused write never carries the secret value in its error', async () => {
  infisicalRecorder.queue('http', 'secrets.set.rejectedEchoingValue');

  const error = await setSecretAsync(
    'project',
    'root',
    'SOME_KEY',
    'placeholder-secret-value-42',
  ).catch((caught: unknown) => caught);

  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).detail).toContain('[REDACTED]');
  expect(JSON.stringify(error)).not.toContain('placeholder-secret-value-42');
  expect(String((error as ApiError).message)).not.toContain('placeholder-secret-value-42');
  expect(infisicalRecorder.isQueueEmpty()).toBe(true);
});
