declare const db: { project: { findMany: (args: unknown) => Promise<unknown> } };

export const fetchNotDeletedById = (ids: string[]) =>
  db.project.findMany({ where: { id: { in: ids }, deletedAt: null } });
