/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { andWhere } from '@inixiative/json-rules';
import type { Prisma } from '@template/db';
import { ArtifactKind } from '@template/db/generated/client/enums';
import { isEmptyObject } from 'es-toolkit';
import type { Context } from 'hono';
import {
  fetchAdmittedRecordsWhere,
  fetchSubmodelAdmittedRecordsWhere,
} from '#/lib/prisma/admittedRecordsWhere';
import type { AppEnv } from '#/types/appEnv';

export const ownerArtifactsQuery = async (c: Context<AppEnv>) => {
  const [admittedReadWhere, admittedManageWhere] = await Promise.all([
    fetchSubmodelAdmittedRecordsWhere(c),
    fetchAdmittedRecordsWhere(c, 'artifact', 'manage'),
  ]);

  return {
    where: andWhere([
      { kind: { not: ArtifactKind.root } },
      admittedReadWhere,
    ]) as Prisma.ArtifactWhereInput,
    include: {
      artifactPermissions: {
        ...(isEmptyObject(admittedManageWhere)
          ? {}
          : { where: { artifact: admittedManageWhere as Prisma.ArtifactWhereInput } }),
        orderBy: { createdAt: 'asc' as const },
      },
    } satisfies Prisma.ArtifactInclude,
    defaultOrderBy: { name: 'asc' as const },
  };
};
