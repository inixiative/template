import { paginate } from '#/lib/paginate';

export const listItems = (c: any, db: any) =>
  paginate(c, db.communicationLog, {
    select: { id: true },
  });

export const listTemplates = (c: any, db: any) =>
  paginate(c, db.emailTemplate, {
    defaultOrderBy: [{ slug: 'asc' }, { updatedAt: 'desc' }],
  });
