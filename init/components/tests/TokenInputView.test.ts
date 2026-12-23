/**
 * Test: TokenInputView logic
 *
 * Tests the token collection and Infisical storage flow
 * without rendering the React component (no ink-testing-library needed).
 * Uses VCR fixtures — run with real credentials to record.
 */

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { infisicalRecorder } from '../../api/infisicalRecorder';

const liveProjectId = process.env.INFISICAL_PROJECT_ID ?? 'proj-123';
const liveTokenId = process.env.PLANETSCALE_TOKEN_ID ?? 'pscale_tkid_test123';
const liveToken = process.env.PLANETSCALE_TOKEN ?? 'pscale_tk_secret456';
const liveOrg = process.env.PLANETSCALE_ORG ?? 'test-org';
const liveRegion = process.env.PLANETSCALE_REGION ?? 'us-east';

describe('TokenInputView - setSecretAsync via VCR', () => {
  beforeEach(() => {
    infisicalRecorder.clearQueues();
  });

  afterEach(() => {
    infisicalRecorder.clearQueues();
  });

  test('setSecretAsync stores tokens in Infisical', async () => {
    infisicalRecorder.queueMany('http', ['secrets.set.ok', 'secrets.set.ok']);

    // Cache-bust to avoid mock.module pollution from other test files
    const { setSecretAsync } = await import(`../../api/setSecretAsync?v=${Date.now()}`);

    await setSecretAsync(liveProjectId, 'root', 'PLANETSCALE_TOKEN_ID', liveTokenId);
    await setSecretAsync(liveProjectId, 'root', 'PLANETSCALE_TOKEN', liveToken);

    expect(infisicalRecorder.isQueueEmpty()).toBe(true);
  }, 60_000);

  test('multiple token fields are stored independently', async () => {
    infisicalRecorder.queueMany('http', [
      'secrets.set.ok',
      'secrets.set.ok',
      'secrets.set.ok',
      'secrets.set.ok',
    ]);

    const { setSecretAsync } = await import(`../../api/setSecretAsync?v=${Date.now()}`);

    const tokens = [
      { key: 'PLANETSCALE_ORGANIZATION', env: 'root', value: liveOrg },
      { key: 'PLANETSCALE_REGION', env: 'root', value: liveRegion },
      { key: 'PLANETSCALE_TOKEN_ID', env: 'root', value: liveTokenId },
      { key: 'PLANETSCALE_TOKEN', env: 'root', value: liveToken },
    ];

    for (const t of tokens) {
      await setSecretAsync(liveProjectId, t.env, t.key, t.value);
    }

    expect(infisicalRecorder.isQueueEmpty()).toBe(true);
  }, 60_000);
});

describe('TokenInputView - fetchSecretOrThrow via VCR', () => {
  beforeEach(() => {
    infisicalRecorder.clearQueues();
  });

  afterEach(() => {
    infisicalRecorder.clearQueues();
  });

  test('fetchSecretOrThrow returns values from VCR fixtures', async () => {
    infisicalRecorder.queueMany('http', ['secrets.read.masked', 'secrets.read.masked']);

    const { fetchSecretOrThrow } = await import(`../../api/fetchSecretOrThrow?v=${Date.now()}`);

    const tokenId = await fetchSecretOrThrow('PLANETSCALE_TOKEN_ID', {
      projectId: liveProjectId,
      environment: 'root',
    });
    const token = await fetchSecretOrThrow('PLANETSCALE_TOKEN', {
      projectId: liveProjectId,
      environment: 'root',
    });

    expect(tokenId).toEqual(expect.any(String));
    expect(token).toEqual(expect.any(String));
    expect(infisicalRecorder.isQueueEmpty()).toBe(true);
  }, 60_000);
});
