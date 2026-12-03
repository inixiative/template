/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import type { WindowControl } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';

const DIRECTION_OPTIONS = [
  { value: 'asc', label: 'ascending' },
  { value: 'desc', label: 'descending' },
];

const countOf = (text: string) => (text === '' ? undefined : Number(text));

export type RuleWindowProps = {
  window: WindowControl;
};

export const RuleWindow = ({ window }: RuleWindowProps) => {
  const [order] = window.orderBy;
  return (
    <div data-slot="rule-window" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Ordered by</span>
      <Select
        aria-label="Order by"
        className="w-44"
        placeholder="No order"
        options={window.orderByOptions}
        value={order?.field ?? ''}
        onChange={(field) => window.setOrderBy([{ field, dir: order?.dir ?? 'asc' }])}
      />
      {order ? (
        <Select
          aria-label="Direction"
          className="w-32"
          options={DIRECTION_OPTIONS}
          value={order.dir}
          onChange={(dir) =>
            window.setOrderBy([{ field: order.field, dir: dir === 'desc' ? 'desc' : 'asc' }])
          }
        />
      ) : null}
      <span className="text-muted-foreground">skip</span>
      <Input
        aria-label="Skip"
        type="number"
        min={0}
        className="w-20"
        value={window.skip ?? ''}
        onChange={(event) => window.setSkip(countOf(event.target.value))}
      />
      <span className="text-muted-foreground">take</span>
      <Input
        aria-label="Take"
        type="number"
        min={1}
        className="w-20"
        value={window.take ?? ''}
        onChange={(event) => window.setTake(countOf(event.target.value))}
      />
    </div>
  );
};
