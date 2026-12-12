/**
 * @atlas
 * @kind constructor
 * @partOf feature:email
 * @uses none
 */
import type { EmailBlock, NewEmailBlockKind } from '@template/ui/lib/email/emailBlockTypes';
import { insertEmailBlock } from '@template/ui/lib/email/insertEmailBlock';
import { newEmailBlockSource } from '@template/ui/lib/email/newEmailBlockSource';
import { parseEmailBlocks } from '@template/ui/lib/email/parseEmailBlocks';
import { removeEmailBlock } from '@template/ui/lib/email/removeEmailBlock';
import { swapEmailBlocks } from '@template/ui/lib/email/swapEmailBlocks';

const stateOf = (mjml: string) => {
  const document = parseEmailBlocks(mjml);
  return { mjml, document, blocks: document.groups.flatMap((group) => group.blocks) };
};
type State = ReturnType<typeof stateOf>;

export const makeEmailBlockEditor = (source: string) => {
  let current = stateOf(source);
  let removed: State | undefined;
  let nextId = current.blocks.length;

  const commit = (mjml: string, keys: string[], undo?: State) => {
    const next = stateOf(mjml);
    const { blocks } = next;
    if (blocks.length !== keys.length) throw new Error('This edit changes the email structure.');
    blocks.forEach((block, index) => {
      block.key = keys[index]!;
    });
    current = next;
    removed = undo;
    return current;
  };

  const indexOf = (block: EmailBlock) => {
    const index = current.blocks.indexOf(block);
    if (index < 0) throw new Error('Select a block from the current draft.');
    return index;
  };
  const keys = () => current.blocks.map((block) => block.key);

  return {
    get state() {
      return current;
    },
    insertAfter: (block: EmailBlock, kind: NewEmailBlockKind | 'duplicate') => {
      const index = indexOf(block);
      const duplicate = kind === 'duplicate';
      if (duplicate && block.kind === 'custom')
        throw new Error('Duplicate custom markup in source.');
      const leaf = duplicate
        ? current.mjml.slice(block.range.from, block.range.to)
        : newEmailBlockSource(kind);
      const order = keys();
      order.splice(index + 1, 0, `${++nextId}:${duplicate ? block.kind : kind}`);
      return commit(insertEmailBlock(current.mjml, block.insertAfter, leaf), order);
    },
    swap: (first: EmailBlock, second: EmailBlock) => {
      const a = indexOf(first);
      const b = indexOf(second);
      if (a === b) return current;
      if (!first.siblingGroup || first.siblingGroup !== second.siblingGroup)
        throw new Error('Choose blocks in the same column.');
      const order = keys();
      order[a] = second.key;
      order[b] = first.key;
      return commit(swapEmailBlocks(current.mjml, first, second), order);
    },
    remove: (block: EmailBlock) => {
      const order = keys();
      order.splice(indexOf(block), 1);
      return commit(removeEmailBlock(current.mjml, block), order, current);
    },
    undoRemoval: () => {
      if (!removed) return current;
      current = removed;
      removed = undefined;
      return current;
    },
  };
};
