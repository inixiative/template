/**
 * @atlas
 * @kind component, componentPrimitive
 * @partOf primitive:ui
 * @uses none
 */
import type { WindowControl } from '@inixiative/rules-builder';
import { Input } from '@template/ui/components/primitives/Input';
import { Select } from '@template/ui/components/primitives/Select';
import { numberFromInput } from '@template/ui/lib/numberFromInput';

export type RuleWindowProps = {
  windowControl: WindowControl;
};

export const RuleWindow = ({ windowControl }: RuleWindowProps) => {
  const { primarySort } = windowControl;
  const { direction } = primarySort;
  return (
    <div data-slot="rule-window" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Ordered by</span>
      <Select
        aria-label="Order by"
        className="w-44"
        options={[{ value: '', label: 'no order' }, ...primarySort.options]}
        value={primarySort.value}
        onChange={primarySort.set}
      />
      {direction ? (
        <Select
          aria-label="Sort direction"
          className="w-32"
          options={direction.options}
          value={direction.value}
          onChange={direction.set}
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
