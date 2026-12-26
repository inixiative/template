/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses feature:email
 */
import { expect, test } from 'bun:test';
import { editEmailBlocks } from '@template/ui/lib/email/editEmailBlocks';
import { parseEmailBlocks } from '@template/ui/lib/email/parseEmailBlocks';

const wrap = (inner: string) =>
  `<mjml><mj-head><mj-preview>unchanged</mj-preview></mj-head><mj-body><mj-section><mj-column>${inner}</mj-column></mj-section></mj-body></mjml>`;
const a = '<mj-text font-size="20px">Hi {{recipient.name}}</mj-text>';
const b = '<mj-button href="https://example.org">Join</mj-button>';
const c = '<mj-divider/>';
const documentFor = (mjml: string) => {
  const doc = parseEmailBlocks(mjml);
  if (!doc) throw new Error('Expected visual document');
  return doc;
};
test('drag rotates a run without reprinting whitespace or conflating identical blocks', () => {
  const source = wrap([a, b, c, a].join('\n   '));
  const moved = editEmailBlocks(source, documentFor(source), 0, { type: 'move', target: 2 });
  expect(moved).toEqual({ selected: 2, mjml: wrap([b, c, a, a].join('\n   ')) });
  if (!moved) throw new Error();
  expect(
    editEmailBlocks(moved.mjml, documentFor(moved.mjml), 2, { type: 'move', target: 0 })?.mjml,
  ).toBe(source);
});

for (const opaque of [
  '<!-- stay -->',
  `{{#component:card}}${b}{{/component:card}}`,
  `{{#slot:body}}${b}{{/slot:body}}`,
  `{{#if rule={}}}${b}{{/if}}`,
  `{{#each data.rows as="row"}}${b}{{/each}}`,
  '<mj-text><a href="#">Rich</a></mj-text>',
  '<mj-raw>freeform</mj-raw>',
]) {
  test(`preserves the boundary at ${opaque}`, () => {
    const source = wrap(a + opaque + c);
    const doc = documentFor(source);
    expect(doc.blocks).toHaveLength(3);
    expect(editEmailBlocks(source, doc, 0, { type: 'move', target: 2 })).toBeNull();
    expect(editEmailBlocks(source, doc, 1, { type: 'remove' })).toBeNull();
    expect(
      editEmailBlocks(source, doc, 0, { type: 'field', field: 'content', value: 'A & <B>' })?.mjml,
    ).toBe(wrap(a.replace('Hi {{recipient.name}}', 'A &amp; &lt;B&gt;') + opaque + c));
  });
}
test('only siblings in the same column move, and partial code stays in source', () => {
  const source = wrap(`${a}</mj-column><mj-column>${b}`);
  expect(editEmailBlocks(source, documentFor(source), 0, { type: 'move', target: 1 })).toBeNull();
  for (const text of [
    '<mjml>',
    wrap(`{{#component:a}}${a}`),
    wrap('<mj-text>'),
    wrap('{{#each rows}}'),
    wrap('<!--'),
  ])
    expect(parseEmailBlocks(text)).toBeNull();
});
test('changing one quoted attribute retains the other attributes and escapes new values', () => {
  const source = wrap(`<mj-image alt='A > B' src="unchanged" />`);
  const doc = documentFor(source);
  expect(doc.blocks[0].fields?.alt?.value).toBe('A > B');
  expect(
    editEmailBlocks(source, doc, 0, { type: 'field', field: 'alt', value: "O'Brien" })?.mjml,
  ).toBe(source.replace('A > B', 'O&#39;Brien'));
  expect(
    editEmailBlocks(source, doc, 0, { type: 'field', field: 'href', value: '"Hi"' })?.mjml,
  ).toContain('href="&quot;Hi&quot;"');
});
test('palette works in empty bodies, followed by a second insertion and removal', () => {
  const empty = '<mjml><mj-body></mj-body></mjml>';
  const one = editEmailBlocks(empty, documentFor(empty), 0, { type: 'add', kind: 'heading' });
  if (!one) throw new Error();
  const two = editEmailBlocks(one.mjml, documentFor(one.mjml), 0, { type: 'add', kind: 'button' });
  if (!two) throw new Error();
  const doc = documentFor(two.mjml);
  expect(doc.blocks.map((block) => block.kind)).toEqual(['heading', 'button']);
  expect(editEmailBlocks(two.mjml, doc, 1, { type: 'remove' })?.mjml).not.toContain('mj-button');
});

test('attribute query parameters keep their literal names through editing', () => {
  const url = 'https://example.org/?id=1&region=eu&copy=yes';
  const source = wrap(`<mj-button href="${url}">Details</mj-button>`);
  const doc = documentFor(source);
  expect(doc.blocks[0].fields?.href?.value).toBe(url);
  const value = `${url}2`;
  const next = editEmailBlocks(source, doc, 0, { type: 'field', field: 'href', value });
  if (!next) throw new Error();
  expect(documentFor(next.mjml).blocks[0].fields?.href?.value).toBe(value);
});

test('adding alongside a protected block leaves nested markup and encoded brace text alone', () => {
  const social = '<mj-social><mj-social-element name="x">X</mj-social-element></mj-social>';
  const literal = '<mj-text>&#123;&#123;recipient.name}}</mj-text>';
  const source = wrap(a + social + literal);
  const doc = documentFor(source);
  expect(doc.blocks.map((b) => b.kind)).toEqual(['text', 'custom', 'custom']);
  expect(editEmailBlocks(source, doc, 1, { type: 'add', kind: 'spacer' })?.mjml).toContain(
    social + literal,
  );
});
