/**
 * @atlas
 * @kind service
 * @partOf feature:tenancy
 * @uses infrastructure:prisma
 */
import { type HydratedRecord, hydrate, type ModelName, toAccessor } from '@template/db';
import { lowerFirst } from 'es-toolkit';

export const ownerIsActive = async (model: ModelName, row: HydratedRecord): Promise<boolean> => {
  const ownerModel = typeof row.ownerModel === 'string' ? row.ownerModel : null;
  if (!ownerModel) return false;
  const hydrated = await hydrate(toAccessor(model), row);
  return Boolean(hydrated[lowerFirst(ownerModel)]);
};
