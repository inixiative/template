/**
 * @atlas
 * @kind utils
 * @partOf feature:tenancy
 * @uses infrastructure:prisma
 */
import {
  ancestorOwnerColumnMappings,
  axisInjectsAncestorOwnerColumns,
  fkColumnsHeldOnAxis,
  type HydratedRecord,
  type ModelName,
  ownerAxisField,
  polymorphicAxis,
} from '@template/db';
import { difference, lowerFirst } from 'es-toolkit';

const ancestorOwnerColumnsAgree = (model: ModelName, hydrated: HydratedRecord): boolean => {
  const axis = polymorphicAxis(model, ownerAxisField);
  const ownerModel = hydrated.ownerModel;
  if (!axisInjectsAncestorOwnerColumns(axis, ownerModel)) return true;
  const ancestorRow = hydrated[lowerFirst(ownerModel)] as Record<string, unknown> | undefined;
  if (!ancestorRow) return false;
  return ancestorOwnerColumnMappings(model, axis, ownerModel).every(
    ({ fromColumn, toColumn }) =>
      (hydrated[toColumn] ?? null) === (ancestorRow[fromColumn] ?? null),
  );
};

export const hydratedOwnerIsActive = (model: ModelName, hydrated: HydratedRecord): boolean => {
  const axis = polymorphicAxis(model, ownerAxisField);
  const kinds = axis.fkMap as Record<string, string[] | undefined>;
  const arm = kinds[String(hydrated.ownerModel)];
  if (!arm) return false;
  const set = Object.values(kinds)
    .flatMap((columns) => columns ?? [])
    .filter((column) => hydrated[column]);
  if (difference(arm, set).length) return false;
  if (difference(set, fkColumnsHeldOnAxis(model, axis, hydrated.ownerModel)).length) return false;
  if (!ancestorOwnerColumnsAgree(model, hydrated)) return false;
  return Object.entries(kinds).every(
    ([kind, columns]) =>
      !columns?.every((column) => set.includes(column)) || Boolean(hydrated[lowerFirst(kind)]),
  );
};
