import { describe, expect, it } from 'bun:test';
import { tokenGuardedByPresenceCheck } from '@template/email/render/authoring';
import { readPreviewText } from '@template/ui/lib/email/readPreviewText';
import { writePreviewText } from '@template/ui/lib/email/writePreviewText';

const WELCOME =
  '<mjml><mj-body><mj-section><mj-column><mj-text>Hi</mj-text></mj-column></mj-section></mj-body></mjml>';

describe('writePreviewText', () => {
  it('adds, changes and removes <mj-preview>', () => {
    expect(readPreviewText(WELCOME)).toBe('');

    const added = writePreviewText(WELCOME, 'See you & soon');
    expect(added).toContain('<mjml><mj-head><mj-preview>See you &amp; soon</mj-preview></mj-head>');
    expect(readPreviewText(added)).toBe('See you & soon');

    const changed = writePreviewText(added, 'Later');
    expect(readPreviewText(changed)).toBe('Later');
    expect(readPreviewText(writePreviewText(changed, ''))).toBe('');
  });

  it('adds the preview inside an existing head', () => {
    const withHead = WELCOME.replace('<mjml>', '<mjml><mj-head><mj-title>t</mj-title></mj-head>');
    expect(writePreviewText(withHead, 'Soon')).toContain(
      '<mj-head><mj-preview>Soon</mj-preview><mj-title>t</mj-title></mj-head>',
    );
  });

  it('keeps a directive’s source byte for byte when the text around it is edited', () => {
    const directive =
      '{{#if rule={"field":"recipient.name","operator":"notEmpty"}}}Tom &amp; Jerry &lt;3{{/if}}';
    const stored = writePreviewText(WELCOME, `Hi ${directive}`);
    expect(stored).toContain(`<mj-preview>Hi ${directive}</mj-preview>`);

    const read = readPreviewText(stored);
    expect(read).toBe(`Hi ${directive}`);
    expect(writePreviewText(stored, `${read}!`)).toContain(
      `<mj-preview>Hi ${directive}!</mj-preview>`,
    );
  });

  it('encodes the text around fields and guards but writes their source as it is', () => {
    const guarded = tokenGuardedByPresenceCheck('recipient.name', 'there');
    const written = writePreviewText(WELCOME, `Hi ${guarded} & {{sender.name}} says “thanks”`);

    expect(written).toContain(
      `<mj-preview>Hi ${guarded} &amp; {{sender.name}} says &ldquo;thanks&rdquo;</mj-preview>`,
    );
    expect(readPreviewText(written)).toBe(`Hi ${guarded} & {{sender.name}} says “thanks”`);
  });

  it('never writes markup typed inside a condition: < and > become entities in a body and JSON escapes in a rule', () => {
    const typed =
      '{{#if rule={"field":"recipient.name","operator":"equals","value":"<b>"}}}a</mj-preview><b>{{else}}{{#if rule={"field":"recipient.email","operator":"notEmpty"}}}<i>{{/if}}{{/if}}';
    const written = writePreviewText(WELCOME, typed);

    expect(written).toContain(
      '<mj-preview>{{#if rule={"field":"recipient.name","operator":"equals","value":"\\u003cb\\u003e"}}}a&lt;/mj-preview&gt;&lt;b&gt;{{else}}{{#if rule={"field":"recipient.email","operator":"notEmpty"}}}&lt;i&gt;{{/if}}{{/if}}</mj-preview>',
    );
    expect(written.match(/<mj-preview>/g)).toHaveLength(1);
    expect(written.match(/<\/mj-preview>/g)).toHaveLength(1);
  });
});
