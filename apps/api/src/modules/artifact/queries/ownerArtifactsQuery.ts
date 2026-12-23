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
import { type ValidatedContext, validatedQuery } from '#/lib/context/validatedRequestData';
import {
  fetchAdmittedRecordsWhere,
  fetchSubmodelAdmittedRecordsWhere,
} from '#/lib/prisma/admittedRecordsWhere';

export const defaultOrderBy = <T>(
  c: ValidatedContext<'query', { orderBy?: string[] }>,
  fallback: T,
): T | undefined => (validatedQuery(c).orderBy?.length ? undefined : fallback);

export const ownerArtifactsQuery = async (c: ValidatedContext<'query', { orderBy?: string[] }>) => {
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
    orderBy: defaultOrderBy(c, { name: 'asc' as const }),
  };
};
