import { describe, expect, it } from 'bun:test';
import { databaseUrlOrThrow, parsePrismaArgs } from './runPrisma';
import { exitCodeFromSpawn } from './spawnPrismaCli';

describe('runPrisma CLI helpers', () => {
  describe('parsePrismaArgs', () => {
    it('parses standard subcommands and flags', () => {
      expect(parsePrismaArgs(['db', 'push', '--accept-data-loss'])).toEqual({
        isHelpOrVersion: false,
        subcommand: 'db push',
        urlOverride: null,
        createOnly: false,
        forceReset: false,
      });

      expect(parsePrismaArgs(['migrate', 'dev', '--name', 'add_foo', '--create-only'])).toEqual({
        isHelpOrVersion: false,
        subcommand: 'migrate dev',
        urlOverride: null,
        createOnly: true,
        forceReset: false,
      });
    });

    it('resolves subcommands even when flags appear before or between tokens', () => {
      expect(parsePrismaArgs(['--config', 'prisma.config.ts', 'db', 'push'])).toMatchObject({
        isHelpOrVersion: false,
        subcommand: 'db push',
      });

      expect(parsePrismaArgs(['db', '--config', 'prisma.config.ts', 'push'])).toMatchObject({
        isHelpOrVersion: false,
        subcommand: 'db push',
      });

      expect(parsePrismaArgs(['migrate', '--config=prisma.config.ts', 'deploy'])).toMatchObject({
        isHelpOrVersion: false,
        subcommand: 'migrate deploy',
      });
    });

    it('extracts --url overrides in both separate and equals forms', () => {
      expect(
        parsePrismaArgs(['db', 'push', '--url', 'postgres://localhost:5432/override']),
      ).toMatchObject({
        subcommand: 'db push',
        urlOverride: 'postgres://localhost:5432/override',
      });

      expect(
        parsePrismaArgs(['migrate', 'deploy', '--url=postgres://localhost:5432/eq']),
      ).toMatchObject({
        subcommand: 'migrate deploy',
        urlOverride: 'postgres://localhost:5432/eq',
      });
    });

    it('marks empty args, help, and version flags as help/version', () => {
      expect(parsePrismaArgs([]).isHelpOrVersion).toBe(true);
      expect(parsePrismaArgs(['db', 'push', '--help']).isHelpOrVersion).toBe(true);
      expect(parsePrismaArgs(['-v']).isHelpOrVersion).toBe(true);
      expect(parsePrismaArgs(['--version']).isHelpOrVersion).toBe(true);
    });

    it('detects --force-reset on db push', () => {
      expect(parsePrismaArgs(['db', 'push', '--force-reset'])).toMatchObject({
        subcommand: 'db push',
        forceReset: true,
      });
    });
  });

  describe('databaseUrlOrThrow', () => {
    it('prefers an explicit --url override over process.env.DATABASE_URL', () => {
      expect(databaseUrlOrThrow('postgres://localhost:5432/override')).toBe(
        'postgres://localhost:5432/override',
      );
    });

    it('falls back to process.env.DATABASE_URL when no override is supplied', () => {
      if (process.env.DATABASE_URL) {
        expect(databaseUrlOrThrow(null)).toBe(process.env.DATABASE_URL);
      }
    });
  });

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
});
