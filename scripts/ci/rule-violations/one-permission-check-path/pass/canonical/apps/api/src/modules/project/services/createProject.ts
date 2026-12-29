import { pseudoRecord } from '@template/db';

export const checkCreate = (permix: { check: (m: string, r: Record<string, unknown>, a: string) => boolean }) =>
  permix.check('project', pseudoRecord('Project', { ownerModel: 'User', userId: 'u1' }), 'create');
