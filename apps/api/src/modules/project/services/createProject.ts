/**
 * @atlas
 * @kind service
 * @partOf feature:project
 * @uses infrastructure:prisma, primitive:authz, primitive:errors
 */
import { db, type Prisma } from '@template/db';
import type { Project } from '@template/db/generated/client/client';
import type { ProjectOwnerModel } from '@template/db/generated/client/enums';
import type { Permix } from '@template/permissions/client';
import { makeError } from '#/lib/errors';
import { holdsOnRecord } from '#/lib/permissions/holdsOnRecord';

export type ProjectOwnerFields = {
  ownerModel: ProjectOwnerModel;
  userId: string | null;
  organizationId: string | null;
  spaceId: string | null;
};

export type CreateProjectInput = Omit<
  Prisma.ProjectUncheckedCreateInput,
  keyof ProjectOwnerFields | 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'
>;

export const createProject = async (
  permix: Permix,
  owner: ProjectOwnerFields,
  input: CreateProjectInput,
): Promise<Project> => {
  const data = { ...input, ...owner };
  if (!(await holdsOnRecord(permix, 'project', { id: '', ...data }, 'create'))) {
    throw makeError({ status: 403, message: 'Access denied' });
  }
  return db.project.create({ data });
};
