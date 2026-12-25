declare const db: {
  withoutDeleted: <T>(fn: () => Promise<T>) => Promise<T>;
  project: {
    findMany: (args: unknown) => Promise<unknown>;
    update: (args: unknown) => Promise<unknown>;
    updateManyAndReturn: (args: unknown) => Promise<unknown>;
    upsert: (args: unknown) => Promise<unknown>;
    create: (args: unknown) => Promise<unknown>;
  };
};

// Comments mentioning where: { deletedAt: null } do not count.
export const fetchAndRevive = async (id: string) => {
  await db.withoutDeleted(() => db.project.findMany({ where: { id } }));
  await db.project.findMany({ where: { NOT: { deletedAt: null } } });
  await db.project.update({ where: { id }, data: { deletedAt: null } });
  await db.project.upsert({
    where: { id },
    create: { id, deletedAt: null },
    update: { deletedAt: null },
  });
  await db.project.create({ data: { id, deletedAt: null } });
};

export const reviveWhere = async (where: Record<string, unknown>) => {
  const patch = { deletedAt: null };
  return db.project.updateManyAndReturn({ where, data: patch });
};
