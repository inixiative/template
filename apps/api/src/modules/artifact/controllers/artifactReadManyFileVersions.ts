/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { hydrate } from '@template/db';
import { FileVersionStatus } from '@template/db/generated/client/enums';
import { check } from '@template/permissions/rebac';
import { contextResource } from '#/lib/context/contextResource';
import { paginate } from '#/lib/prisma/paginate';
import { makeController } from '#/lib/utils/makeController';
import { artifactReadManyFileVersionsRoute } from '#/modules/artifact/routes/artifactReadManyFileVersions';
import { fetchArtifactMinimumReadableVersionOrThrow } from '#/modules/artifact/services/fileVersionUtils';
import { validateFileArtifact } from '#/modules/artifact/validations/validateFileArtifact';

const containsStatusFilter = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some(containsStatusFilter);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(
    ([key, child]) => key === 'status' || containsStatusFilter(child),
  );
};

export const artifactReadManyFileVersionsController = makeController(
  artifactReadManyFileVersionsRoute,
  async (c, respond) => {
    const artifact = contextResource<'artifact'>(c);
    validateFileArtifact(artifact);
    const permix = c.get('permix');
    const hydrated = await hydrate('artifact', artifact);
    const minimumVersion = await fetchArtifactMinimumReadableVersionOrThrow(
      permix,
      artifact,
      hydrated,
    );
    const canOperate = check(permix, 'artifact', hydrated, 'operate');
    const hasStatusFilter = containsStatusFilter(c.get('bracketQuery')?.searchFields);
    const restrictToActive = !canOperate || !hasStatusFilter;

    const { data, pagination } = await paginate(c, c.get('db').fileVersion, {
      where: {
        artifactId: artifact.id,
        version: { gte: minimumVersion },
        ...(restrictToActive ? { status: FileVersionStatus.active } : {}),
      },
      omit: { key: true },
      orderBy: { version: 'desc' },
    });
    return respond.ok(data, { pagination });
  },
);
