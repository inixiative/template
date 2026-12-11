/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { WindowControl } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { numberFromInput } from '@template/ui/lib/numberFromInput';

const NO_ORDER = '';

export type RuleWindowProps = {
  windowControl: WindowControl;
};

export const RuleWindow = ({ windowControl }: RuleWindowProps) => {
  const [order, ...remainingOrder] = windowControl.orderBy;
  return (
    <div data-slot="rule-window" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Ordered by</span>
      <Select
        aria-label="Order by"
        className="w-44"
        options={[{ value: NO_ORDER, label: 'no order' }, ...windowControl.orderByOptions]}
        value={order?.field ?? NO_ORDER}
        onChange={(field) =>
          windowControl.setOrderBy(
            field === NO_ORDER
              ? []
              : [
                  { field, dir: order?.dir ?? 'asc' },
                  ...remainingOrder.filter((entry) => entry.field !== field),
                ],
          )
        }
      />
      {order ? (
        <Select
          aria-label="Sort direction"
          className="w-32"
          options={windowControl.directionOptions}
          value={order.dir}
          onChange={(dir) =>
            windowControl.setOrderBy([
              { field: order.field, dir: dir === 'desc' ? 'desc' : 'asc' },
              ...remainingOrder,
            ])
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
        onChange={(event) => windowControl.setSkip(numberFromInput(event.currentTarget))}
      />
      <span className="text-muted-foreground">take</span>
      <Input
        aria-label="Take"
        type="number"
        min={1}
        className="w-20"
        value={windowControl.take ?? ''}
        onChange={(event) => windowControl.setTake(numberFromInput(event.currentTarget))}
      />
    </div>
  );
};
