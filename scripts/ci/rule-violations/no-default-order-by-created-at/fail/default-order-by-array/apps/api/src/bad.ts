import { paginate } from '#/lib/paginate';

export const listItems = (c: any, db: any) =>
  paginate(c, db.communicationLog, {
    defaultOrderBy: [{ createdAt: 'desc' }],
  });
