declare const db: { project: { findMany: (args: unknown) => Promise<unknown> } };

export const fetchWithEquals = (id: string) =>
  db.project.findMany({ where: { id, deletedAt: { equals: null } } });
