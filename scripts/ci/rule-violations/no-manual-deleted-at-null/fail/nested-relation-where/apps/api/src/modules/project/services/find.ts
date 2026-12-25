declare const db: { space: { findMany: (args: unknown) => Promise<unknown> } };

export const fetchSpaces = (userId: string) =>
  db.space.findMany({ where: { spaceUsers: { some: { userId, deletedAt: null } } } });
