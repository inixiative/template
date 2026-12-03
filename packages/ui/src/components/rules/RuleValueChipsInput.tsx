/**
 * @atlas
 * @kind component
 * @partOf primitive:ui
 * @uses none
 */
import { Icon } from '@iconify/react';
import { cn } from '@template/ui/lib/utils';
import { useState } from 'react';

export type RuleValueChipsInputProps = {
  value: string[];
  onChange: (value: string[]) => void;
  isNumeric: boolean;
  className?: string;
  'aria-label'?: string;
};

export const RuleValueChipsInput = ({
  value,
  onChange,
  isNumeric,
  className,
  'aria-label': ariaLabel,
}: RuleValueChipsInputProps) => {
  const [draft, setDraft] = useState('');
  const commitDraft = () => {
    const next = draft.trim();
    setDraft('');
    if (next && !value.includes(next)) onChange([...value, next]);
  };
  return (
    <div
      data-slot="rule-chips-input"
      className={cn(
        'flex min-h-9 min-w-44 flex-wrap items-center gap-1 rounded-md border border-input bg-background px-2 py-1 text-sm',
        className,
      )}
    >
      {value.map((entry) => (
        <span
          key={entry}
          className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs"
        >
          {entry}
          <button
            type="button"
            aria-label={`Remove ${entry}`}
            onClick={() => onChange(value.filter((held) => held !== entry))}
            className="text-muted-foreground transition-colors hover:text-destructive"
          >
            <Icon icon="lucide:x" className="size-3" />
          </button>
        </span>
      ))}
      <input
        aria-label={ariaLabel ?? 'Add value'}
        type={isNumeric ? 'number' : 'text'}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault();
            commitDraft();
            return;
          }
          if (event.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={commitDraft}
        placeholder={value.length ? '' : 'type a value, Enter'}
        className="min-w-20 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
      />
    </div>
  );
};
