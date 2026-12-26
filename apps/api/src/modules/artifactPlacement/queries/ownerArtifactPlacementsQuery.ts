/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma, primitive:authz
 */
import { andWhere } from '@inixiative/json-rules';
import type { Prisma } from '@template/db';
import { ArtifactKind } from '@template/db/generated/client/enums';
import type { Context } from 'hono';
import { searchFieldsFromContext } from '#/lib/context/searchFieldsFromContext';
import { fetchAdmittedRecordsWhere } from '#/lib/prisma/admittedRecordsWhere';
import {
  contextArtifactOwner,
  type OwnerRef,
  ownerColumns,
} from '#/modules/artifact/services/artifactOwner';
import type { AppEnv } from '#/types/appEnv';

const hasContainerFilter = (c: Context<AppEnv>): boolean => {
  const searchFields = searchFieldsFromContext(c);
  return Boolean(
    searchFields && ('containerArtifactId' in searchFields || 'containerArtifact' in searchFields),
  );
};

const ownerArtifactPlacementsWhere = async (
  c: Context<AppEnv>,
  owner: OwnerRef,
): Promise<Prisma.ArtifactPlacementWhereInput> => {
  const ownerFields = ownerColumns(owner);
  const containerScope: Prisma.ArtifactPlacementWhereInput = {
    containerArtifact: hasContainerFilter(c)
      ? ownerFields
      : { kind: ArtifactKind.root, ...ownerFields },
  };
  const admittedWhere = await fetchAdmittedRecordsWhere(c, 'artifactPlacement', 'read');
  return andWhere([
    containerScope as Record<string, unknown>,
    admittedWhere,
  ]) as Prisma.ArtifactPlacementWhereInput;
};

export const ownerArtifactPlacementsQuery = async (c: Context<AppEnv>) => ({
  where: await ownerArtifactPlacementsWhere(c, contextArtifactOwner(c)),
  include: { artifact: true, containerArtifact: true },
  defaultOrderBy: { createdAt: 'desc' as const },
});
