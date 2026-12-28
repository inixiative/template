/**
 * @atlas
 * @kind query
 * @partOf feature:files
 * @uses infrastructure:prisma
 */
import type { Prisma } from '@template/db';

export const selectResourceBindingSourceArtifact = {
  id: true,
  name: true,
  kind: true,
} as const;

export const selectResourceBindingTarget = {
  id: true,
  name: true,
} as const;

export const includeResourceBinding = {
  sourceArtifact: { select: selectResourceBindingSourceArtifact },
  targetUser: { select: selectResourceBindingTarget },
  targetOrganization: { select: selectResourceBindingTarget },
  targetSpace: { select: selectResourceBindingTarget },
} satisfies Prisma.ResourceBindingInclude;
