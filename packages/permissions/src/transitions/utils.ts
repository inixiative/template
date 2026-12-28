/**
 * @atlas
 * @kind constant
 * @partOf primitive:authz
 * @uses none
 */
import { type Condition, Operator } from '@inixiative/json-rules';

export const creating: Condition = { field: 'id', operator: Operator.notExists };
export const updating: Condition = { field: 'id', operator: Operator.exists };
