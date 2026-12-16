/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { locateEmailErrors } from '@template/ui/lib/email/locateEmailErrors';
import { parseEmailBlocks } from '@template/ui/lib/email/parseEmailBlocks';
import type { PreflightFindingGroup } from '@template/ui/lib/email/preflightReportTypes';
import { UNEDITABLE_PART_REASON } from '@template/ui/lib/email/uneditablePartReason';

const MJML =
  '<mjml><mj-body><mj-section><mj-column><mj-text>Hi</mj-text><mj-button>Go</mj-button></mj-column></mj-section><mj-section><mj-column><mj-text>a</mj-text></mj-column><mj-column><mj-text>{{recipient.nope}}</mj-text></mj-column></mj-section></mj-body></mjml>';

const group = (over: Partial<PreflightFindingGroup>): PreflightFindingGroup => ({
  key: over.code ?? 'k',
  count: 1,
  code: 'x',
  severity: 'error',
  message: 'Problem',
  ...over,
});

const rangeOf = (needle: string) => {
  const from = MJML.indexOf(needle);
  return { from, to: from + needle.length };
};

describe('locateEmailErrors', () => {
  it('puts a finding on the block that contains it, and on targets otherwise', () => {
    const document = parseEmailBlocks(MJML);
    const button = document.groups[0]?.blocks.find((block) => block.kind === 'button');
    const custom = document.groups[0]?.blocks.find((block) => block.kind === 'custom');
    if (!button || !custom) throw new Error('expected a button and a custom block');

    const located = locateEmailErrors(
      [
        group({
          code: 'button.href.missing',
          message: 'A button has no link.',
          ranges: [rangeOf('<mj-button>')],
        }),
        group({
          code: 'token.unresolved',
          message: 'Unknown field.',
          ranges: [rangeOf('{{recipient.nope}}')],
        }),
        group({ code: 'subject.missing', message: 'No subject.', target: 'subject' }),
        group({ code: 'unsubscribe.missing', message: 'No unsubscribe link.', target: 'email' }),
        group({ code: 'spam', severity: 'warning', message: 'Spammy.' }),
      ],
      document,
    );

    expect(located.byBlock.get(button.key)).toEqual(['A button has no link.']);
    expect(located.byBlock.get(custom.key)).toEqual([`Unknown field. ${UNEDITABLE_PART_REASON}`]);
    expect(located.subject).toEqual(['No subject.']);
    expect(located.items.map(({ blockKey, target }) => blockKey ?? target)).toEqual([
      button.key,
      custom.key,
      'subject',
      'email',
    ]);
  });

  it('never drops an error: a range outside every block, or a group with no ranges, still gets an item', () => {
    const document = parseEmailBlocks(MJML);

    const located = locateEmailErrors(
      [
        group({
          code: 'button.href.missing',
          key: 'b',
          message: 'A button has no link.',
          count: 2,
          ranges: [rangeOf('<mj-button>'), { from: 0, to: 6 }],
        }),
        group({ code: 'render.warning', key: 'r', message: 'Broken.', target: 'email' }),
      ],
      document,
    );

    expect(
      located.items.map((item) => [item.message, item.blockKey === null ? 'unplaced' : 'block']),
    ).toEqual([
      ['A button has no link.', 'block'],
      ['A button has no link.', 'unplaced'],
      ['Broken.', 'unplaced'],
    ]);
  });
});
