/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import type { Prisma } from '@template/db';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import { ARTIFACT_OWNER_SELECT } from '#/modules/artifact/services/artifactOwner';
import { includeResourceBinding } from '#/modules/resourceBinding/queries/resourceBindingIncludes';

export const includeArtifactDetail = {
  artifactPlacementsAsArtifact: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      containerArtifact: {
        include: { artifactPermissions: { orderBy: { createdAt: 'asc' as const } } },
      },
    },
  },
  artifactPlacementsAsContainer: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      artifact: {
        include: {
          artifactPermissions: { orderBy: { createdAt: 'asc' as const } },
          artifactPlacementsAsArtifact: {
            select: {
              id: true,
              containerArtifact: { select: ARTIFACT_OWNER_SELECT },
            },
          },
        },
      },
    },
  },
  artifactPermissions: { orderBy: { createdAt: 'asc' as const } },
  artifactEffectivePermissions: { include: { artifactPermission: true } },
  resourceBindings: {
    orderBy: { createdAt: 'asc' as const },
    include: includeResourceBinding,
  },
  fileVersions: {
    where: { status: FileVersionStatus.active },
    omit: { key: true },
    orderBy: { version: 'desc' as const },
  },
} satisfies Prisma.ArtifactInclude;
