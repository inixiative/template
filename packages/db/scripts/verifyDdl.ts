/**
 * @atlas
 * @kind script
 * @partOf infrastructure:prisma
 * @uses none
 */
import { databaseUrlOrThrow, verifyDdlOrThrow } from './runPrisma';

await verifyDdlOrThrow(databaseUrlOrThrow());
