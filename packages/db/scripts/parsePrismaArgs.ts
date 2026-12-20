/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { type ParseArgsConfig, parseArgs } from 'node:util';

const COMMANDS: Record<string, ParseArgsConfig['options']> = {
  'db push': { 'accept-data-loss': { type: 'boolean' } },
  'migrate deploy': {},
  'migrate dev': { name: { type: 'string', short: 'n' }, 'create-only': { type: 'boolean' } },
};

export type PrismaArgs = { command: string; flags: string[]; createOnly: boolean };

/**
 * The Prisma command to run and its flags. Anything else throws: `--force-reset` drops `public` and
 * its extensions, and `--url`, `--config` and `--schema` would point Prisma at a database other than
 * the one the managed DDL is checked on.
 */
export const parsePrismaArgs = (args: string[]): PrismaArgs => {
  const command = args.slice(0, 2).join(' ');
  const options = COMMANDS[command];
  if (!options)
    throw new Error(`runPrisma.ts runs ${Object.keys(COMMANDS).join(', ')}, not '${command}'.`);
  // Strict: an unknown flag, a value on a boolean flag or an extra argument throws.
  const { values } = parseArgs({ args: args.slice(2), options, strict: true });
  const flags = Object.entries(values).flatMap(([flag, value]) =>
    value === true ? [`--${flag}`] : [`--${flag}`, String(value)],
  );
  return { command, flags, createOnly: values['create-only'] === true };
};
