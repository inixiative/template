declare const db: { project: { findMany: (args: unknown) => Promise<unknown> } };

export const fetchByIds = (ids: string[]) =>
  db.project.findMany({ where: { OR: ids.map((id) => ({ id, deletedAt: null })) } });
