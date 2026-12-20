import { describe, expect, it } from 'bun:test';
import { parsePrismaArgs } from './parsePrismaArgs';

describe('parsePrismaArgs', () => {
  it('takes the commands and flags the repository uses', () => {
    expect(parsePrismaArgs(['db', 'push', '--accept-data-loss'])).toEqual({
      command: 'db push',
      flags: ['--accept-data-loss'],
      createOnly: false,
    });
    expect(parsePrismaArgs(['migrate', 'dev', '-n', 'add_foo', '--create-only'])).toEqual({
      command: 'migrate dev',
      flags: ['--name=add_foo', '--create-only'],
      createOnly: true,
    });
    expect(parsePrismaArgs(['migrate', 'deploy']).flags).toEqual([]);
    // Passed on as two arguments, Prisma would read the second as its own flag.
    expect(parsePrismaArgs(['migrate', 'dev', '--name=--config=other.ts']).flags).toEqual([
      '--name=--config=other.ts',
    ]);
  });

  // Prisma reads `--force-reset=false` as `--force-reset`, and a flag after `--` as a plain argument.
  it.each([
    [['db', 'push', '--force-reset']],
    [['db', 'push', '--force-reset=false']],
    [['db', 'push', '--accept-data-loss=false']],
    [['db', 'push', '--url', 'postgres://elsewhere/db']],
    [['migrate', 'deploy', '--config=other.config.ts']],
    [['migrate', 'deploy', '--schema', 'other.prisma']],
    [['migrate', 'dev', '--create-only=true']],
    [['migrate', 'dev', '--', 'extra']],
    [['--config', 'other.config.ts', 'db', 'push']],
    [['migrate', 'reset']],
    [[]],
  ])('refuses %p', (args) => {
    expect(() => parsePrismaArgs(args)).toThrow();
  });
});
