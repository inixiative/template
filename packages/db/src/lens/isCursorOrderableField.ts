/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:prisma
 * @uses none
 */
import { isScalarType } from '@inixiative/field-map';
import { getOperatorsForKind, Operator } from '@inixiative/json-rules';

type OrderableFieldShape = {
  readonly kind: string;
  readonly type?: string;
  readonly isRequired?: boolean;
  readonly isList?: boolean;
};

// why: keyset cursor seeks require non-null non-list scalars whose Prisma filter supports gt/lt
export const isCursorOrderableField = (field: OrderableFieldShape | undefined): boolean => {
  if (!field || field.kind !== 'scalar' || !field.isRequired || field.isList) return false;
  if (!isScalarType(field.type)) return false;
  return getOperatorsForKind(field.type, 'toPrisma').field.includes(Operator.greaterThan);
};
