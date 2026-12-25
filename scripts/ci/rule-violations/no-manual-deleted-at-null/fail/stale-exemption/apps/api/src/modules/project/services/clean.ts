declare const db: { project: { findMany: (args: unknown) => Promise<unknown> } };

export const cleanFind = (id: string) => db.project.findMany({ where: { id } });
