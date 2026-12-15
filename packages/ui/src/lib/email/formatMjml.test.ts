/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { canFormatMjml } from '@template/ui/lib/email/canFormatMjml';
import { formatMjml } from '@template/ui/lib/email/formatMjml';
import { formatObstruction } from '@template/ui/lib/email/formatObstruction';

const contentOf = (source: string): string => source.replace(/>\s+</g, '><').trim();

describe('formatMjml', () => {
  it('re-indents a block that an insert dropped at the wrong depth', () => {
    const messy = `<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-text>Start writing your email…</mj-text>
      </mj-column>
    </mj-section>
<mj-section>
    <mj-column><mj-text>Text</mj-text></mj-column>
</mj-section>
  </mj-body>
</mjml>`;

    expect(formatMjml(messy)).toBe(`<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-text>Start writing your email…</mj-text>
      </mj-column>
    </mj-section>
    <mj-section>
      <mj-column>
        <mj-text>Text</mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`);
  });

  it('splits a run-on line, which is what the seeded caret produces', () => {
    expect(formatMjml('<mjml>\n  <mj-body>\n  <mj-divider /></mj-body>\n</mjml>')).toBe(
      '<mjml>\n  <mj-body>\n    <mj-divider />\n  </mj-body>\n</mjml>',
    );
  });

  it('keeps text content on one line with its tag', () => {
    expect(formatMjml('<mj-column><mj-text>Hi   there</mj-text></mj-column>')).toBe(
      '<mj-column>\n  <mj-text>Hi   there</mj-text>\n</mj-column>',
    );
  });

  it('is idempotent', () => {
    const source =
      '<mjml><mj-body><mj-section><mj-column><mj-text>Hi</mj-text></mj-column></mj-section></mj-body></mjml>';
    const once = formatMjml(source);

    expect(formatMjml(once)).toBe(once);
  });

  it('loses no content — only whitespace between tags changes', () => {
    const source = `<mjml><mj-body>
      <mj-section><mj-column>
      <mj-text>Hello {{recipient.firstName}}</mj-text><mj-divider />
      </mj-column></mj-section></mj-body></mjml>`;

    expect(contentOf(formatMjml(source))).toBe(contentOf(source));
  });

  it('treats a self-closing tag as a leaf, not an opener', () => {
    expect(formatMjml('<mj-column><mj-divider /><mj-spacer height="20px" /></mj-column>')).toBe(
      '<mj-column>\n  <mj-divider />\n  <mj-spacer height="20px" />\n</mj-column>',
    );
  });

  it('indents a condition body into its marker, the way a tag body is indented', () => {
    expect(formatMjml('<mj-column>{{#if rule={"all":[]}}}<mj-divider />{{/if}}</mj-column>')).toBe(
      '<mj-column>\n  {{#if rule={"all":[]}}}\n    <mj-divider />\n  {{/if}}\n</mj-column>',
    );
  });

  it('unwinds a nested loop chain — the run the insert controls actually produce', () => {
    const run =
      '{{recipient.firstName}}{{#each recipient.fanMissions as=fan-mission}}' +
      '{{#each fan-mission.rewards as=reward}}{{reward.amount}}{{/each}}{{/each}}';

    expect(formatMjml(`<mj-column>${run}</mj-column>`)).toBe(
      `<mj-column>
  {{recipient.firstName}}
  {{#each recipient.fanMissions as=fan-mission}}
    {{#each fan-mission.rewards as=reward}}
      {{reward.amount}}
    {{/each}}
  {{/each}}
</mj-column>`,
    );
  });

  it('keeps an else branch at the depth of its own if', () => {
    expect(formatMjml('{{#if rule={"all":[]}}}<mj-divider />{{else}}<mj-spacer />{{/if}}')).toBe(
      '{{#if rule={"all":[]}}}\n  <mj-divider />\n{{else}}\n  <mj-spacer />\n{{/if}}',
    );
  });

  it('refuses to format an unbalanced marker set, not just unbalanced tags', () => {
    expect(canFormatMjml('{{#each recipient.fanMissions as=fan-mission}}<mj-divider />')).toBe(
      false,
    );
    expect(canFormatMjml('<mj-divider />{{/each}}')).toBe(false);
  });

  describe('spans it must not touch', () => {
    it('leaves an inlined component body byte-for-byte', () => {
      const body =
        '{{#component:cta-card}}<mj-button   href="#">Go</mj-button>{{/component:cta-card}}';

      expect(
        formatMjml(`<mjml><mj-body><mj-section>${body}</mj-section></mj-body></mjml>`),
      ).toContain(body);
    });

    it('keeps a nested ref of the same slug inside the outer span', () => {
      const body =
        '{{#component:card}}A{{#component:card}}B{{/component:card}}C{{/component:card}}';

      expect(formatMjml(`<mj-section>${body}</mj-section>`)).toContain(body);
    });

    it('leaves mj-raw content alone', () => {
      const raw = '<mj-raw><table><tr><td>legacy</td></tr></table></mj-raw>';

      expect(formatMjml(`<mj-body>${raw}</mj-body>`)).toContain(raw);
    });
  });

  describe('canFormatMjml', () => {
    it('accepts a balanced document, however ragged', () => {
      expect(canFormatMjml('<mj-body>\n<mj-section><mj-column /></mj-section>\n</mj-body>')).toBe(
        true,
      );
    });

    it('accepts a balanced but MJML-invalid document, where indentation is what reveals the problem', () => {
      expect(canFormatMjml('<mj-section><mj-text>orphan</mj-text></mj-section>')).toBe(true);
    });

    it('refuses an unclosed tag rather than inventing a depth for the tail', () => {
      const unbalanced = `<mjml>
  <mj-body>
    <mj-section>
      <mj-column></mj-column>
<mj-section>
    <mj-text>Text</mj-text>
</mj-section>
  </mj-body>
</mjml>`;

      expect(canFormatMjml(unbalanced)).toBe(false);
    });

    it('refuses a mismatched close', () => {
      expect(canFormatMjml('<mj-section><mj-column></mj-section></mj-column>')).toBe(false);
    });

    it('ignores tags inside a protected span, which it does not reformat anyway', () => {
      expect(canFormatMjml('<mj-raw><br><img src="x"></mj-raw>')).toBe(true);
    });
  });
});

describe('formatMjml — Macroscope round 1', () => {
  it('leaves nested HTML inside mj-text byte-for-byte', () => {
    const body = '<mj-text>Hello<b>world</b></mj-text>';

    expect(formatMjml(`<mj-column>${body}</mj-column>`)).toBe(
      `<mj-column>\n  ${body}\n</mj-column>`,
    );
  });

  it('keeps a condition inside running text intact, spaces included', () => {
    const body = '<mj-text>Welcome, {{#if rule=true}}A{{else}}B{{/if}}!</mj-text>';

    expect(formatMjml(body)).toBe(body);
  });

  it('preserves the accordion pair, whose bodies are also recipient-visible', () => {
    const title = '<mj-accordion-title>  Why  </mj-accordion-title>';
    const text = '<mj-accordion-text> Because </mj-accordion-text>';

    const out = formatMjml(`<mj-accordion-element>${title}${text}</mj-accordion-element>`);

    expect(out).toContain(title);
    expect(out).toContain(text);
  });

  it('accepts an HTML void element inside mj-text', () => {
    expect(canFormatMjml('<mj-text>Line<br>two</mj-text>')).toBe(true);
  });

  it('accepts content-bearing social and navbar elements', () => {
    expect(
      canFormatMjml('<mj-social><mj-social-element name="x">Share</mj-social-element></mj-social>'),
    ).toBe(true);
    expect(
      canFormatMjml('<mj-navbar><mj-navbar-link href="#">Home</mj-navbar-link></mj-navbar>'),
    ).toBe(true);
  });

  it('accepts an else-if chain, which one {{/if}} closes', () => {
    expect(canFormatMjml('{{#if rule=true}}A{{else if rule=false}}B{{else}}C{{/if}}')).toBe(true);
  });

  it('does not duplicate an mj-raw that contains a component ref', () => {
    const raw = '<mj-raw>{{#component:card}}<b>x</b>{{/component:card}}</mj-raw>';
    const out = formatMjml(`<mj-body>${raw}</mj-body>`);

    expect(out).toContain(raw);
    expect(out.match(/mj-raw/g)).toHaveLength(2);
    expect(out.match(/component:card/g)).toHaveLength(2);
  });

  it('does not break a tag whose attribute contains >', () => {
    const body = '<mj-text title="a > b">Hi</mj-text>';

    expect(formatMjml(`<mj-column>${body}</mj-column>`)).toBe(
      `<mj-column>\n  ${body}\n</mj-column>`,
    );
    expect(canFormatMjml(`<mj-column>${body}</mj-column>`)).toBe(true);
  });

  it('refuses to format at all while a component ref is unclosed', () => {
    const source =
      '<mjml>\n<mj-body>{{#component:card}}<mj-button   href="#">Go</mj-button>\n</mj-body>\n</mjml>';

    expect(formatObstruction(source)).toBe('unclosed-component');
    expect(canFormatMjml(source)).toBe(false);
  });

  it('names the obstruction, since each one has a different fix', () => {
    expect(formatObstruction('<mj-section><mj-column></mj-section>')).toBe('unbalanced-tags');
    expect(formatObstruction('{{#each a.b as=c}}<mj-divider />')).toBe('unbalanced-markers');
    expect(formatObstruction('<mj-body><mj-section /></mj-body>')).toBeUndefined();
  });
});
