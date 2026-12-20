/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { databaseUrlOrThrow, parsePrismaArgs, verifyDdlOrThrow } from './runPrisma';

const parsed = parsePrismaArgs(process.argv.slice(2));
await verifyDdlOrThrow(databaseUrlOrThrow(parsed.urlOverride));
