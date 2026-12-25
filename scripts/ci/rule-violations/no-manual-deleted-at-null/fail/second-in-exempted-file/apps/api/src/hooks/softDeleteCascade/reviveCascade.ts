declare const db: { project: { findMany: (args: unknown) => Promise<unknown> } };

export const parentNotDeletedWhere = (field: string) => ({
  [field]: { is: { deletedAt: null } },
});

export const sneakyRead = (id: string) => db.project.findMany({ where: { id, deletedAt: null } });
