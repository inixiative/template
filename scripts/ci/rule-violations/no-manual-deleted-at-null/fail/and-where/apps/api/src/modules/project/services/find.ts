declare const andWhere: (clauses: unknown[]) => unknown;

export const buildCombined = (id: string) => andWhere([{ id }, { deletedAt: null }]);
