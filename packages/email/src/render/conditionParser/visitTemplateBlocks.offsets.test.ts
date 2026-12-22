import { describe, expect, it } from 'bun:test';
import { visitTemplateBlocks } from '@template/email/render/conditionParser/visitTemplateBlocks';
import { tokenFieldPaths } from '@template/email/rules/tokenFieldPaths';

describe('visitTemplateBlocks source offsets', () => {
  it('gives every text run, branch and loop its range in the root source, at any depth', () => {
    const source =
      'A{{#if rule={"field":"recipient.x","operator":"exists"}}}B{{#each data.items as=item}}C{{item.name}}{{/each}}{{else}}D{{/if}}E';
    const texts: string[] = [];
    const blocks: string[] = [];
    const tokens: string[] = [];

    visitTemplateBlocks(source, {
      text: (text, { bindings }, from) => {
        texts.push(source.slice(from, from + text.length));
        for (const token of tokenFieldPaths(text, bindings)) {
          tokens.push(
            `${token.path}=${source.slice(from + token.index, from + token.index + token.length)}`,
          );
        }
      },
      branch: (_branch, branchIndex, { from, to }) => {
        if (branchIndex === 0) blocks.push(source.slice(from, to));
        return undefined;
      },
      loop: (_block, _loop, { from, to }) => {
        blocks.push(source.slice(from, to));
        return undefined;
      },
    });

    expect(texts.filter(Boolean)).toEqual(['A', 'B', 'C{{item.name}}', 'D', 'E']);
    expect(blocks).toEqual([
      source.slice(1, -1),
      '{{#each data.items as=item}}C{{item.name}}{{/each}}',
    ]);
    expect(tokens).toEqual(['data.items.name={{item.name}}']);
  });
});
