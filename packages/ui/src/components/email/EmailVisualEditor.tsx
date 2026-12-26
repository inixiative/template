/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */
import { Icon } from '@iconify/react';
import { EmailBlockFields } from '@template/ui/components/email/EmailBlockFields';
import { emailModes } from '@template/ui/components/email/EmailModes.localization';
import { Button } from '@template/ui/components/primitives/Button';
import { useLocalization } from '@template/ui/hooks/useLocalization';
import { editEmailBlocks } from '@template/ui/lib/email/editEmailBlocks';
import type { EmailBlock, NewEmailBlockKind } from '@template/ui/lib/email/emailBlockTypes';
import type { parseEmailBlocks } from '@template/ui/lib/email/parseEmailBlocks';
import { cn } from '@template/ui/lib/utils';
import { type DragEvent, useRef, useState } from 'react';

const palette: [NewEmailBlockKind, string][] = [
  ['heading', 'lucide:heading'],
  ['text', 'lucide:type'],
  ['button', 'lucide:mouse-pointer-click'],
  ['image', 'lucide:image'],
  ['divider', 'lucide:minus'],
  ['spacer', 'lucide:move-vertical'],
];

type Props = {
  mjml: string;
  doc: ReturnType<typeof parseEmailBlocks>;
  selected: number;
  onSelect: (index: number) => void;
  onChange: (mjml: string, typing: boolean, selected: number) => void;
  openSource: () => void;
};

const BlockContent = ({ block }: { block: EmailBlock }) => {
  const copy = useLocalization(emailModes);
  const text = block.fields?.content?.value ?? (block.fields?.alt?.value || block.label);
  if (block.kind === 'divider')
    return <span className="my-2 block border-t border-foreground/40" />;
  if (block.kind === 'spacer')
    return <span className="block border-y border-dashed py-1">{block.fields?.height?.value}</span>;
  return (
    <span
      className={cn(
        'block truncate text-sm',
        block.kind === 'heading' && 'text-lg font-semibold',
        block.kind === 'button' &&
          'w-fit max-w-full rounded bg-primary px-3 py-1 text-primary-foreground',
      )}
    >
      {text || copy[block.kind]}
    </span>
  );
};

export const EmailVisualEditor = ({
  mjml,
  doc,
  selected,
  onSelect,
  onChange,
  openSource,
}: Props) => {
  const copy = useLocalization(emailModes);
  const drag = useRef<{ index: number; source: string } | null>(null);
  const [over, setOver] = useState<number>();
  const sourceButton = (
    <Button type="button" size="sm" variant="outline" onClick={openSource}>
      {copy.editSource}
    </Button>
  );
  if (!doc)
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">{copy.unsupported}</p>
        {sourceButton}
      </div>
    );
  const { blocks } = doc;
  const block = blocks[selected];
  const edit = (action: Parameters<typeof editEmailBlocks>[3], index = selected) => {
    const next = editEmailBlocks(mjml, doc, index, action);
    if (!next) return;
    onChange(next.mjml, action.type === 'field', next.selected);
  };
  const canDrop = (index: number) => {
    const current = drag.current;
    if (!current || current.source !== mjml || current.index === index) return false;
    const group = blocks[index]?.group;
    return (
      group !== undefined &&
      blocks
        .slice(Math.min(current.index, index), Math.max(current.index, index) + 1)
        .every((b) => b.group === group)
    );
  };
  const drop = (event: DragEvent, index: number) => {
    event.preventDefault();
    if (canDrop(index)) edit({ type: 'move', target: index }, drag.current?.index);
    drag.current = null;
    setOver(undefined);
  };
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <h3 className="text-sm font-medium">{copy.add}</h3>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {palette.map(([kind, icon]) => (
            <Button
              key={kind}
              type="button"
              size="sm"
              variant="outline"
              className="gap-1.5 px-1 text-xs"
              onClick={() => edit({ type: 'add', kind })}
            >
              <Icon icon={icon} className="size-4" />
              {copy[kind]}
            </Button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <h3 className="text-sm font-medium">{copy.body}</h3>
          <span className="text-xs text-muted-foreground">{copy.move}</span>
        </div>
        {!blocks.length && <p className="text-sm text-muted-foreground">{copy.empty}</p>}
        <ol className="space-y-1.5">
          {blocks.map((item, index) => {
            const movable = item.group !== undefined;
            const idleIcon = movable ? 'lucide:square' : 'lucide:code';
            const up = movable && blocks[index - 1]?.group === item.group;
            const down = movable && blocks[index + 1]?.group === item.group;
            return (
              <li
                key={item.from}
                className={cn(
                  'flex flex-wrap min-w-0 items-center rounded-md border p-1',
                  index === selected && 'border-primary bg-muted',
                  over === index && 'ring-2 ring-primary',
                )}
                onDragOver={(event) => {
                  if (canDrop(index)) {
                    event.preventDefault();
                    setOver(index);
                  } else setOver(undefined);
                }}
                onDrop={(event) => drop(event, index)}
              >
                <button
                  type="button"
                  className={cn(
                    'flex min-w-0 flex-1 items-center gap-2 rounded px-1 py-1 text-left hover:bg-muted',
                    (up || down) && 'cursor-grab',
                  )}
                  aria-pressed={selected === index}
                  draggable={up || down}
                  onDragStart={(event) => {
                    drag.current = { index, source: mjml };
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('application/x-email-block', String(index));
                  }}
                  onDragEnd={() => {
                    drag.current = null;
                    setOver(undefined);
                  }}
                  onClick={() => onSelect(index === selected ? -1 : index)}
                >
                  <Icon
                    icon={up || down ? 'lucide:grip-vertical' : idleIcon}
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted-foreground">{copy[item.kind]}</span>
                    <BlockContent block={item} />
                  </span>
                </button>
                {(up || down) && (
                  <div className="flex">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={copy.up}
                      disabled={!up}
                      onClick={() => edit({ type: 'move', target: index - 1 }, index)}
                    >
                      <Icon icon="lucide:arrow-up" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label={copy.down}
                      disabled={!down}
                      onClick={() => edit({ type: 'move', target: index + 1 }, index)}
                    >
                      <Icon icon="lucide:arrow-down" />
                    </Button>
                  </div>
                )}
                {block && selected === index && (
                  <EmailBlockFields
                    block={block}
                    openSource={openSource}
                    remove={() => edit({ type: 'remove' })}
                    change={(field, value) => edit({ type: 'field', field, value }, index)}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
};
