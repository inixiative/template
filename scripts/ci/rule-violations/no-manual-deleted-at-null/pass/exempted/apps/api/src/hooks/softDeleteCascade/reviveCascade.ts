export const parentNotDeletedWhere = (field: string) => ({
  [field]: { is: { deletedAt: null } },
});
