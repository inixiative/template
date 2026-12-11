import { describe, expect, it } from 'bun:test';
import { tokenGuardedByPresenceCheck } from '@template/email/render/authoring';
import { editablePreviewText } from '@template/ui/lib/email/editablePreviewText';
import { mjmlWithPreviewText } from '@template/ui/lib/email/mjmlWithPreviewText';

const WELCOME =
  '<mjml><mj-body><mj-section><mj-column><mj-text>Hi</mj-text></mj-column></mj-section></mj-body></mjml>';

describe('mjmlWithPreviewText', () => {
  it.each([
    '<mj-head />',
    '<mj-head><mj-preview/></mj-head>',
    '<mj-head><!-- </mj-head> --></mj-head>',
  ])('round trips a preview in %s', (head) => {
    const source = WELCOME.replace('<mjml>', `<mjml>${head}`);
    expect(editablePreviewText(mjmlWithPreviewText(source, 'Hello'))).toBe('Hello');
  });

  it('adds, changes and removes <mj-preview>', () => {
    expect(editablePreviewText(WELCOME)).toBe('');

    const added = mjmlWithPreviewText(WELCOME, 'See you & soon');
    expect(added).toContain('<mjml><mj-head><mj-preview>See you &amp; soon</mj-preview></mj-head>');
    expect(editablePreviewText(added)).toBe('See you & soon');

    const changed = mjmlWithPreviewText(added, 'Later');
    expect(editablePreviewText(changed)).toBe('Later');
    expect(editablePreviewText(mjmlWithPreviewText(changed, ''))).toBe('');
  });

  it('adds the preview inside an existing head', () => {
    const withHead = WELCOME.replace('<mjml>', '<mjml><mj-head><mj-title>t</mj-title></mj-head>');
    expect(mjmlWithPreviewText(withHead, 'Soon')).toContain(
      '<mj-head><mj-preview>Soon</mj-preview><mj-title>t</mj-title></mj-head>',
    );
  });

  it('keeps a directive’s source byte for byte when the text around it is edited', () => {
    const directive =
      '{{#if rule={"field":"recipient.name","operator":"notEmpty"}}}Tom &amp; Jerry &lt;3{{/if}}';
    const stored = mjmlWithPreviewText(WELCOME, `Hi ${directive}`);
    expect(stored).toContain(`<mj-preview>Hi ${directive}</mj-preview>`);

    const read = editablePreviewText(stored);
    expect(read).toBe(`Hi ${directive}`);
    expect(mjmlWithPreviewText(stored, `${read}!`)).toContain(
      `<mj-preview>Hi ${directive}!</mj-preview>`,
    );
  });

  it('encodes the text around fields and guards but writes their source as it is', () => {
    const guarded = tokenGuardedByPresenceCheck('recipient.name', 'there');
    const written = mjmlWithPreviewText(WELCOME, `Hi ${guarded} & {{sender.name}} says “thanks”`);

    expect(written).toContain(
      `<mj-preview>Hi ${guarded} &amp; {{sender.name}} says &ldquo;thanks&rdquo;</mj-preview>`,
    );
    expect(editablePreviewText(written)).toBe(`Hi ${guarded} & {{sender.name}} says “thanks”`);
  });

  it('never writes markup typed inside a condition: < and > become entities in a body and JSON escapes in a rule', () => {
    const typed =
      '{{#if rule={"field":"recipient.name","operator":"equals","value":"<b>"}}}a</mj-preview><b>{{else}}{{#if rule={"field":"recipient.email","operator":"notEmpty"}}}<i>{{/if}}{{/if}}';
    const written = mjmlWithPreviewText(WELCOME, typed);

    expect(written).toContain(
      '<mj-preview>{{#if rule={"field":"recipient.name","operator":"equals","value":"\\u003cb\\u003e"}}}a&lt;/mj-preview&gt;&lt;b&gt;{{else}}{{#if rule={"field":"recipient.email","operator":"notEmpty"}}}&lt;i&gt;{{/if}}{{/if}}</mj-preview>',
    );
    expect(written.match(/<mj-preview>/g)).toHaveLength(1);
    expect(written.match(/<\/mj-preview>/g)).toHaveLength(1);
  });
});
