import { describe, expect, it } from 'bun:test';
import { exitCodeFromSpawn } from './spawnPrismaCli';

describe('exitCodeFromSpawn', () => {
  it('returns numeric exit codes verbatim', () => {
    expect(exitCodeFromSpawn({ exitCode: 0, signalCode: null })).toBe(0);
    expect(exitCodeFromSpawn({ exitCode: 1, signalCode: null })).toBe(1);
    expect(exitCodeFromSpawn({ exitCode: 2, signalCode: null })).toBe(2);
  });

  it('maps signal termination to non-zero 128 + signal instead of 0', () => {
    expect(exitCodeFromSpawn({ exitCode: null, signalCode: 'SIGKILL' })).toBe(137);
    expect(exitCodeFromSpawn({ exitCode: null, signalCode: 'SIGTERM' })).toBe(143);
    expect(exitCodeFromSpawn({ exitCode: null, signalCode: 9 })).toBe(137);
    expect(exitCodeFromSpawn({ exitCode: null, signalCode: 'UNKNOWN_SIGNAL' })).toBe(1);
    expect(exitCodeFromSpawn({ exitCode: null, signalCode: null })).toBe(1);
  });
});
