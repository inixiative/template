/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { ValueType } from '@inixiative/json-rules';
import { Badge } from '@template/ui/components/primitives/Badge';

export type ValueTypeBadgeProps = {
  type: ValueType | null;
  accepted?: boolean;
};

const formatValueType = (type: ValueType) =>
  `${type.kind ?? 'any'}${type.isList ? '[]' : ''}${type.nullable ? '?' : ''}`;

export const ValueTypeBadge = ({ type, accepted }: ValueTypeBadgeProps) => {
  if (!type) return null;
  const label = formatValueType(type);
  const rejected = accepted === false;
  return (
    <Badge
      data-slot="value-type-badge"
      tone={rejected ? 'destructive' : 'muted'}
      aria-label={rejected ? `Incompatible type: ${label}` : `Inferred type: ${label}`}
    >
      {label}
    </Badge>
  );
};
