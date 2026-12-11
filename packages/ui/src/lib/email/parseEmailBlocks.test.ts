/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { editablePreviewText } from '@template/ui/lib/email/editablePreviewText';
import type { EmailBlock } from '@template/ui/lib/email/emailBlockTypes';
import { insertEmailBlock } from '@template/ui/lib/email/insertEmailBlock';
import { newEmailBlockSource } from '@template/ui/lib/email/newEmailBlockSource';
import { parseEmailBlocks } from '@template/ui/lib/email/parseEmailBlocks';
import { removeEmailBlock } from '@template/ui/lib/email/removeEmailBlock';
import { swapEmailBlocks } from '@template/ui/lib/email/swapEmailBlocks';
import { updateButtonBlock } from '@template/ui/lib/email/updateButtonBlock';
import { updateImageBlock } from '@template/ui/lib/email/updateImageBlock';
import { updateTextBlock } from '@template/ui/lib/email/updateTextBlock';

const HEADER =
  '{{#component:header}}<mj-section><mj-column><mj-text font-size="20px" font-weight="600">{{sender.name}}</mj-text></mj-column></mj-section>{{/component:header}}';
const FOOTER =
  '{{#component:footer}}<mj-section><mj-column><mj-text font-size="12px" color="#888888">You are receiving this email because you are a member of {{sender.name}}.{{#if rule={"field":"system.unsubscribeUrl","operator":"notEmpty"}}} <a href="{{system.unsubscribeUrl}}">Unsubscribe</a>{{/if}}</mj-text></mj-column></mj-section>{{/component:footer}}';

const WELCOME = `<mjml>
  <mj-body>
    ${HEADER}
    <mj-section>
      <mj-column>
        <mj-text font-size="16px">Welcome, {{#if rule={"field":"recipient.name","operator":"notEmpty"}}}{{recipient.name}}{{else}}there{{/if}}!</mj-text>
        <mj-text font-size="14px" color="#555555">Thanks for joining {{sender.name}}. We're glad to have you.</mj-text>
        <mj-button href="{{recipient.portalLink}}" background-color="#111111">Open the portal</mj-button>
        <mj-image src="https://example.com/a.png" alt="A" />
        <mj-divider />
      </mj-column>
    </mj-section>
    <mj-section><mj-column><mj-text>Left</mj-text></mj-column><mj-column><mj-text>Right</mj-text></mj-column></mj-section>
    ${FOOTER}
  </mj-body>
</mjml>`;

const allBlocks = (mjml: string): EmailBlock[] =>
  parseEmailBlocks(mjml).groups.flatMap((group) => group.blocks);
const byKind = (mjml: string, kind: EmailBlock['kind']) =>
  allBlocks(mjml).filter((block) => block.kind === kind);
const bodyBlocks = (mjml: string): EmailBlock[] =>
  parseEmailBlocks(mjml).groups.find((group) => group.componentSlug === null)?.blocks ?? [];

describe('parseEmailBlocks', () => {
  it('ignores a commented-out body before the actual body', () => {
    const source = WELCOME.replace('<mjml>', '<mjml><!-- <mj-body>old</mj-body> -->');
    expect(parseEmailBlocks(source).leadingInsert).toBeNull();
    expect(allBlocks(source).map((block) => block.kind)).toEqual(
      allBlocks(WELCOME).map((block) => block.kind),
    );
  });

  it('groups the header and footer components and recognises each block kind', () => {
    const { groups, leadingInsert } = parseEmailBlocks(WELCOME);

    expect(groups.map((group) => group.componentSlug)).toEqual(['header', null, 'footer']);
    expect(groups[1]?.blocks.map((block) => block.kind)).toEqual([
      'text',
      'text',
      'button',
      'image',
      'divider',
      'custom',
    ]);
    expect(groups[0]?.blocks.map((block) => block.kind)).toEqual(['text']);
    expect(groups[2]?.blocks.map((block) => block.kind)).toEqual(['text']);
    expect(leadingInsert).toBeNull();
    expect(groups[2]?.insertAfter).toBeNull();
  });

  it('reads button and image attributes', () => {
    const [button] = byKind(WELCOME, 'button');
    const [image] = byKind(WELCOME, 'image');

    expect(button).toMatchObject({ label: 'Open the portal', href: '{{recipient.portalLink}}' });
    expect(image).toMatchObject({ src: 'https://example.com/a.png', alt: 'A', href: '' });
  });

  it('keeps every block range inside the source so an edit-free save is byte-identical', () => {
    for (const block of allBlocks(WELCOME)) {
      expect(WELCOME.slice(block.range.from, block.range.to).length).toBe(
        block.range.to - block.range.from,
      );
    }
    const [first] = byKind(WELCOME, 'text');
    if (first?.kind !== 'text') throw new Error('expected a text block');
    expect(updateTextBlock(WELCOME, first, first.html)).toBe(WELCOME);
  });

  it('treats a text with markup it cannot edit as a custom block', () => {
    const mjml =
      '<mjml><mj-body><mj-section><mj-column><mj-text><table><tr><td>x</td></tr></table></mj-text></mj-column></mj-section></mj-body></mjml>';

    expect(allBlocks(mjml).map((block) => block.kind)).toEqual(['custom']);
  });

  it('reads a heading as its own kind', () => {
    const mjml = `<mjml><mj-body><mj-section><mj-column>${newEmailBlockSource('heading')}</mj-column></mj-section></mj-body></mjml>`;

    expect(allBlocks(mjml)).toMatchObject([{ kind: 'heading', html: 'New heading' }]);
  });

  it('creates a thin light divider, not MJML’s default thick black rule', () => {
    expect(newEmailBlockSource('divider')).toBe(
      '<mj-divider border-width="1px" border-color="#e0e0e0" />',
    );
  });

  it('offers an insert at the top of a body with no header', () => {
    const mjml = '<mjml><mj-body></mj-body></mjml>';

    expect(parseEmailBlocks(mjml)).toEqual({
      groups: [],
      leadingInsert: {
        at: 'mjml><mj-body>'.length + 1,
        isSectionWrapped: true,
        componentSlug: null,
      },
    });
  });
});

describe('block edits', () => {
  it('replaces only the edited text', () => {
    const [, second] = bodyBlocks(WELCOME);
    if (second?.kind !== 'text') throw new Error('expected a text block');

    const next = updateTextBlock(WELCOME, second, 'Hello again');

    expect(next).toBe(
      WELCOME.replace("Thanks for joining {{sender.name}}. We're glad to have you.", 'Hello again'),
    );
  });

  it('sets a button label and link and keeps the other attributes', () => {
    const [button] = byKind(WELCOME, 'button');
    if (button?.kind !== 'button') throw new Error('expected a button');

    const next = updateButtonBlock(WELCOME, button, {
      label: 'Go <now>',
      href: 'https://example.com/x',
    });

    expect(next).toContain(
      '<mj-button href="https://example.com/x" background-color="#111111">Go &lt;now&gt;</mj-button>',
    );
  });

  it('sets image attributes and drops an empty link', () => {
    const [image] = byKind(WELCOME, 'image');
    if (image?.kind !== 'image') throw new Error('expected an image');

    const linked = updateImageBlock(WELCOME, image, {
      src: 'https://example.com/b.png',
      alt: 'B "quoted"',
      href: 'https://x.y',
    });
    expect(linked).toContain(
      '<mj-image src="https://example.com/b.png" alt="B &quot;quoted&quot;" href="https://x.y" />',
    );

    const [relinked] = byKind(linked, 'image');
    if (relinked?.kind !== 'image') throw new Error('expected an image');
    expect(
      updateImageBlock(linked, relinked, { src: 'https://example.com/b.png', alt: 'B', href: '' }),
    ).toContain('<mj-image src="https://example.com/b.png" alt="B" />');
  });

  it('inserts a new block into the column after a block, or as a new section after the header', () => {
    const [button] = byKind(WELCOME, 'button');
    if (!button) throw new Error('expected a button');
    const afterButton = insertEmailBlock(
      WELCOME,
      button.insertAfter,
      newEmailBlockSource('divider'),
    );
    expect(allBlocks(afterButton).filter((block) => block.kind === 'divider')).toHaveLength(2);

    const header = parseEmailBlocks(WELCOME).groups[0];
    if (!header?.insertAfter) throw new Error('expected an insert after the header');
    const afterHeader = insertEmailBlock(
      WELCOME,
      header.insertAfter,
      newEmailBlockSource('button'),
    );
    const { groups } = parseEmailBlocks(afterHeader);
    expect(groups.map((group) => group.componentSlug)).toEqual(['header', null, 'footer']);
    expect(groups[1]?.blocks[0]).toMatchObject({ kind: 'button', href: '', label: 'Button' });
  });

  it('removes a block, and the whole section when it was the only block', () => {
    const [divider] = byKind(WELCOME, 'divider');
    if (!divider) throw new Error('expected a divider');
    expect(byKind(removeEmailBlock(WELCOME, divider), 'divider')).toHaveLength(0);

    const lone =
      '<mjml><mj-body><mj-section><mj-column><mj-divider /></mj-column></mj-section></mj-body></mjml>';
    const [only] = allBlocks(lone);
    if (!only) throw new Error('expected a block');
    expect(removeEmailBlock(lone, only)).toBe('<mjml><mj-body></mj-body></mjml>');
  });

  it('removes the whole component when its last block is removed, so the stored one does not come back', () => {
    const footer = parseEmailBlocks(WELCOME).groups.find(
      (group) => group.componentSlug === 'footer',
    );
    const [only] = footer?.blocks ?? [];
    if (!only) throw new Error('expected the footer block');

    const next = removeEmailBlock(WELCOME, only);

    expect(next).not.toContain('component:footer');
    expect(parseEmailBlocks(next).groups.map((group) => group.componentSlug)).toEqual([
      'header',
      null,
    ]);
  });

  it('swaps two neighbouring blocks', () => {
    const [, , button, image] = bodyBlocks(WELCOME);
    if (!button || !image) throw new Error('expected blocks');

    const swapped = bodyBlocks(swapEmailBlocks(WELCOME, button, image)).map((block) => block.kind);

    expect(swapped).toEqual(['text', 'text', 'image', 'button', 'divider', 'custom']);
  });
});

describe('block identity and labels', () => {
  it('reads an escaped button label as text, so editing it does not escape it twice', () => {
    const mjml =
      '<mjml><mj-body><mj-section><mj-column><mj-button href="https://x.y">Terms &amp; Conditions</mj-button></mj-column></mj-section></mj-body></mjml>';
    const [button] = allBlocks(mjml);
    if (button?.kind !== 'button') throw new Error('expected a button');

    expect(button.label).toBe('Terms & Conditions');
    expect(updateButtonBlock(mjml, button, { label: button.label, href: 'https://z' })).toContain(
      '>Terms &amp; Conditions</mj-button>',
    );
  });
});

describe('components, slots and unreadable directives', () => {
  const blocksOf = (mjml: string) => parseEmailBlocks(mjml).groups.flatMap((group) => group.blocks);

  it('reads a :default slot inside a component as one block, so Remove takes only the slot', () => {
    const mjml =
      '<mjml><mj-body>{{#component:cta-block}}<mj-section><mj-column><mj-text>Before</mj-text>{{#slot:cta:default}}<mj-button href="https://x.y">Go</mj-button>{{/slot:cta}}<mj-text>After</mj-text></mj-column></mj-section>{{/component:cta-block}}</mj-body></mjml>';
    const blocks = blocksOf(mjml);

    expect(blocks.map((block) => block.kind)).toEqual(['text', 'custom', 'text']);
    const slot = blocks[1] as EmailBlock;
    const removed = removeEmailBlock(mjml, slot);
    expect(removed).toContain('<mj-text>Before</mj-text><mj-text>After</mj-text>');
    expect(removed).toContain('{{/component:cta-block}}');
  });

  it('ends a directive it cannot read at the next tag, so removing it never takes what follows', () => {
    const mjml =
      '<mjml><mj-body><mj-section><mj-column>{{#unknown thing}}<mj-text>Kept</mj-text></mj-column></mj-section></mj-body></mjml>';
    const [broken, kept] = blocksOf(mjml);

    expect(broken).toMatchObject({ kind: 'custom' });
    expect(kept).toMatchObject({ kind: 'text', html: 'Kept' });
    expect(removeEmailBlock(mjml, broken as EmailBlock)).toContain('<mj-text>Kept</mj-text>');
  });

  it('reports component tags that do not pair instead of showing a shared component as body blocks', () => {
    const document = parseEmailBlocks(
      '<mjml><mj-body>{{#component:footer}}<mj-section><mj-column><mj-text>x</mj-text></mj-column></mj-section></mj-body></mjml>',
    );

    expect(document.groups).toEqual([]);
    expect(document.parseError).toMatch(/Unclosed component/);
  });

  it('shows a button label decoded once, and changes nothing when only the link changes', () => {
    const mjml =
      '<mjml><mj-body><mj-section><mj-column><mj-button href="https://a.b">  Don&#39;t   miss&nbsp;out </mj-button></mj-column></mj-section></mj-body></mjml>';
    const [button] = blocksOf(mjml);
    if (button?.kind !== 'button') throw new Error('expected a button');

    expect(button.label).toBe("Don't   miss\u00a0out");
    const relinked = updateButtonBlock(mjml, button, { label: button.label, href: 'https://c.d' });
    expect(relinked).toContain('href="https://c.d">  Don&#39;t   miss&nbsp;out </mj-button>');
  });
});

describe('preview text', () => {
  it('reads nothing when the email has no <mj-preview>', () => {
    expect(editablePreviewText(WELCOME)).toBe('');
  });

  it('decodes the text but keeps a directive’s source byte for byte', () => {
    const directive =
      '{{#if rule={"field":"recipient.name","operator":"notEmpty"}}}Tom &amp; Jerry &lt;3{{/if}}';
    const stored = WELCOME.replace(
      '<mjml>',
      `<mjml><mj-head><mj-preview>See you &amp; soon ${directive}</mj-preview></mj-head>`,
    );

    expect(editablePreviewText(stored)).toBe(`See you & soon ${directive}`);
  });
});
