/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import type { Prisma } from '@template/db';
import { FileVersionStatus } from '@template/db/generated/client/enums';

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
              containerArtifact: {
                select: {
                  ownerModel: true,
                  userId: true,
                  organizationId: true,
                  spaceId: true,
                },
              },
            },
          },
        },
      },
    },
  },
  artifactPermissions: { orderBy: { createdAt: 'asc' as const } },
  artifactEffectivePermissions: { include: { artifactPermission: true } },
  resourceBindings: { orderBy: { createdAt: 'asc' as const } },
  fileVersions: {
    where: { status: FileVersionStatus.active },
    omit: { key: true },
    orderBy: { version: 'desc' as const },
    take: 1,
  },
} satisfies Prisma.ArtifactInclude;
