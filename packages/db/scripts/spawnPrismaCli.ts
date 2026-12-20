/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { constants as osConstants } from 'node:os';
import { join } from 'node:path';

const packageRoot = join(import.meta.dirname, '..');

export const exitCodeFromSpawn = (result: {
  readonly exitCode: number | null;
  readonly signalCode?: string | number | null;
}): number => {
  if (result.exitCode !== null) return result.exitCode;
  if (typeof result.signalCode === 'number') return 128 + result.signalCode;
  if (result.signalCode) {
    const signalNumber = (osConstants.signals as Record<string, number | undefined>)[
      result.signalCode
    ];
    if (typeof signalNumber === 'number') return 128 + signalNumber;
  }
  return 1;
};

export const spawnPrismaCli = (args: readonly string[]): number =>
  exitCodeFromSpawn(
    Bun.spawnSync(['bun', 'run', 'prisma', ...args], {
      cwd: packageRoot,
      stdin: 'inherit',
      stdout: 'inherit',
      stderr: 'inherit',
    }),
  );
