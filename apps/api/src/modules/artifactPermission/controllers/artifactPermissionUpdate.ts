/**
 * @atlas
 * @kind controller
 * @partOf feature:files
 * @uses primitive:routeTemplates, primitive:authz
 */
import { hydrate } from '@template/db';
import { check } from '@template/permissions/rebac';
import { contextResource } from '#/lib/context/contextResource';
import { makeError } from '#/lib/errors';
import { makeController } from '#/lib/utils/makeController';
import { validateArtifactPermissionFromVersion } from '#/modules/artifact/validations/validateArtifactPermissionGrant';
import { artifactPermissionUpdateRoute } from '#/modules/artifactPermission/routes/artifactPermissionUpdate';
import { withLockedArtifactPermission } from '#/modules/artifactPermission/services/withLockedArtifactPermission';

export const artifactPermissionUpdateController = makeController(
  artifactPermissionUpdateRoute,
  async (c, respond) => {
    const db = c.get('db');
    const permission = contextResource<'artifactPermission'>(c);
    const body = c.req.valid('json');
    const permix = c.get('permix');
    const updated = await withLockedArtifactPermission(permission, async (current, hydrated) => {
      const hydratedPermission = {
        ...(await hydrate('artifactPermission', current)),
        artifact: hydrated,
      };
      const canWrite = (role: typeof current.role) =>
        check(permix, 'artifactPermission', { ...hydratedPermission, role }, 'manage');
      if (!canWrite(current.role) || (body.role && !canWrite(body.role))) {
        throw makeError({ status: 403, message: 'Forbidden' });
      }
      validateArtifactPermissionFromVersion(permix, hydrated, current.fromVersion);
      if (body.fromVersion !== undefined) {
        validateArtifactPermissionFromVersion(permix, hydrated, body.fromVersion);
      }
      // why: moving fromVersion forward (revoking older versions) triggers preserveOnRevoke / copy-on-revoke in FEAT-030.
      return db.artifactPermission.update({ where: { id: current.id }, data: body });
    });
    return respond.ok(updated);
  },
);
