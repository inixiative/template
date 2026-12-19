/**
 * @atlas
 * @kind middleware
 * @partOf primitive:authz
 * @uses infrastructure:prisma
 */
import { type HydratedRecord, hydrate, isAccessorName } from '@template/db';
import type { MiddlewareHandler } from 'hono';
import {
  type EntitlementLensCache,
  hasUnrestrictedRead,
  projectAdmittedRows,
} from '#/lib/permissions/projectAdmittedRows';
import type { AppEnv, ProjectRows } from '#/types/appEnv';

// For lists whose model inherits read from its owner, after validateSubmodelPermission.
export const attachSubmodelReadProjection: MiddlewareHandler<AppEnv> = async (c, next) => {
  const resourceType = c.get('resourceType');
  const resource = c.get('resource');
  const submodel = c.get('routeConfig')?.submodel;
  const permix = c.get('permix');
  if (!resourceType || !resource || !submodel || !isAccessorName(submodel))
    throw new Error('Expected an owner-scoped list');
  const lenses: EntitlementLensCache = new Map();
  const unrestricted = await hasUnrestrictedRead(
    permix,
    resourceType,
    await hydrate(resourceType, resource as HydratedRecord),
    lenses,
  );
  const project: ProjectRows | null = unrestricted
    ? null
    : (rows) => projectAdmittedRows(permix, submodel, rows);
  if (c.env?.readProjection) c.env.readProjection.project = project;
  c.set(
    'projectRows',
    unrestricted ? null : (rows) => projectAdmittedRows(permix, submodel, rows, lenses),
  );
  await next();
};
