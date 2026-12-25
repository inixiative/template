declare const db: { project: { findMany: (args: unknown) => Promise<unknown> } };

export const fetchInTest = (id: string) =>
  db.project.findMany({ where: { id, deletedAt: null } });
