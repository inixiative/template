/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { WindowControl } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { numberFromInputText } from '@template/ui/lib/numberFromInputText';

const NO_ORDER = '';

const SORT_DIRECTION_OPTIONS = [
  { value: 'asc', label: 'ascending' },
  { value: 'desc', label: 'descending' },
];

export type RuleWindowProps = {
  windowControl: WindowControl;
};

export const RuleWindow = ({ windowControl }: RuleWindowProps) => {
  const [order] = windowControl.orderBy;
  return (
    <div data-slot="rule-window" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Ordered by</span>
      <Select
        aria-label="Order by"
        className="w-44"
        options={[{ value: NO_ORDER, label: 'no order' }, ...windowControl.orderByOptions]}
        value={order?.field ?? NO_ORDER}
        onChange={(field) =>
          windowControl.setOrderBy(field === NO_ORDER ? [] : [{ field, dir: order?.dir ?? 'asc' }])
        }
      />
      {order ? (
        <Select
          aria-label="Sort direction"
          className="w-32"
          options={SORT_DIRECTION_OPTIONS}
          value={order.dir}
          onChange={(dir) =>
            windowControl.setOrderBy([{ field: order.field, dir: dir === 'desc' ? 'desc' : 'asc' }])
          }
        />
      ) : null}
      <span className="text-muted-foreground">skip</span>
      <Input
        aria-label="Skip"
        type="number"
        min={0}
        className="w-20"
        value={windowControl.skip ?? ''}
        onChange={(event) => windowControl.setSkip(numberFromInputText(event.target.value))}
      />
      <span className="text-muted-foreground">take</span>
      <Input
        aria-label="Take"
        type="number"
        min={1}
        className="w-20"
        value={windowControl.take ?? ''}
        onChange={(event) => windowControl.setTake(numberFromInputText(event.target.value))}
      />
    </div>
  );
};
