export const buildFilter = (id: string) => {
  const where = { id, deletedAt: null };
  return where;
};
