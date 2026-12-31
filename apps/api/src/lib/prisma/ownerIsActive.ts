/**
 * @atlas
 * @kind service
 * @partOf feature:tenancy
 * @uses infrastructure:prisma, primitive:caching
 */
import { type HydratedRecord, hydrate, type ModelName, toAccessor } from '@template/db';
import { hydratedOwnerIsActive } from '#/lib/prisma/hydratedOwnerIsActive';

export const ownerIsActive = async (model: ModelName, row: HydratedRecord): Promise<boolean> =>
  hydratedOwnerIsActive(model, await hydrate(toAccessor(model), row));
