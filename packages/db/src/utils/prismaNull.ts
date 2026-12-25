/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { Prisma } from '@template/db/generated/client/client';

export const isPrismaNull = (value: unknown): boolean =>
  value === Prisma.DbNull || value === Prisma.JsonNull;

export const isCleared = (value: unknown): boolean =>
  value === undefined || value === null || isPrismaNull(value);

export const toPrismaJsonValue = (
  value: Record<string, unknown> | null | undefined,
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined => {
  if (value === undefined) return undefined;
  return value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue);
};
