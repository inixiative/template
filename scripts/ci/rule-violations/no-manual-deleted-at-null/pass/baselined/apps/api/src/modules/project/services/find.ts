declare const db: { project: { findMany: (args: unknown) => Promise<unknown> } };

export const legacyFind = (id: string) => db.project.findMany({ where: { id, deletedAt: null } });
