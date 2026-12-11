/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
export const deletedAtWhereFromQuery = (deleted: string | undefined) => {
  if (deleted === 'true') return { not: null };
  if (deleted === 'false') return null;
  return undefined;
};
