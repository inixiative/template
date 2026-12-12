import { describe, expect, it } from 'bun:test';
import { parseBlockSpans } from '@template/email/render/parseBlockSpans';

describe('parseBlockSpans', () => {
  it('gives every component and slot, :default slots included, its source range and inner range', () => {
    const source =
      'A{{#component:footer}}<mj-text>x</mj-text>{{#slot:cta:default}}<mj-button>Go</mj-button>{{/slot:cta}}{{/component:footer}}B';
    const spans = parseBlockSpans(source);

    expect(spans.map(({ kind, name, isDefault }) => ({ kind, name, isDefault }))).toEqual([
      { kind: 'component', name: 'footer', isDefault: false },
      { kind: 'slot', name: 'cta', isDefault: true },
    ]);
    const [footer, cta] = spans;
    expect(source.slice(footer?.from, footer?.to)).toBe(source.slice(1, -1));
    expect(source.slice(cta?.from, cta?.to)).toBe(
      '{{#slot:cta:default}}<mj-button>Go</mj-button>{{/slot:cta}}',
    );
    expect(source.slice(cta?.innerFrom, cta?.innerTo)).toBe('<mj-button>Go</mj-button>');
  });

  it('pairs a nested same-name slot with its own close', () => {
    const source = '{{#slot:a}}1{{#slot:a}}2{{/slot:a}}3{{/slot:a}}';
    const [outer, inner] = parseBlockSpans(source);

    expect(source.slice(outer?.innerFrom, outer?.innerTo)).toBe('1{{#slot:a}}2{{/slot:a}}3');
    expect(source.slice(inner?.innerFrom, inner?.innerTo)).toBe('2');
  });
});
