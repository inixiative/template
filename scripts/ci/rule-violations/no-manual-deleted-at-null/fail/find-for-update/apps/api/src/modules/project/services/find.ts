declare const db: { findForUpdate: (model: string, where: unknown) => Promise<unknown> };

export const lockProject = (id: string) => db.findForUpdate('Project', { id, deletedAt: null });
