/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { MJML_SOURCE_MARK_CLASS } from '@template/ui/lib/email/mjmlSourceMarkClass';
import { mjmlSourceMarks } from '@template/ui/lib/email/mjmlSourceMarks';

const marked = (text: string) =>
  mjmlSourceMarks(text).map(({ from, to, className }) => [text.slice(from, to), className]);

describe('mjmlSourceMarks', () => {
  it('colours a token by its scope root and a loop binding as a binding', () => {
    expect(marked('{{recipient.name}} {{sender.name}} {{item.title}}')).toEqual([
      ['{{recipient.name}}', MJML_SOURCE_MARK_CLASS.recipient],
      ['{{sender.name}}', MJML_SOURCE_MARK_CLASS.sender],
      ['{{item.title}}', MJML_SOURCE_MARK_CLASS.binding],
    ]);
  });

  it('marks a whole rule marker, payload included, without marking tokens inside it', () => {
    const text = '{{#if rule={"field":"recipient.name","operator":"notEmpty"}}}x{{/if}}';

    expect(marked(text)).toEqual([
      [
        '{{#if rule={"field":"recipient.name","operator":"notEmpty"}}}',
        MJML_SOURCE_MARK_CLASS.rule,
      ],
      ['{{/if}}', MJML_SOURCE_MARK_CLASS.rule],
    ]);
  });

  it('separates component tags, override slots and default slots', () => {
    expect(
      marked(
        '{{#component:card}}{{#slot:body:default}}{{/slot:body}}{{#slot:cta}}{{/slot:cta}}{{/component:card}}',
      ),
    ).toEqual([
      ['{{#component:card}}', MJML_SOURCE_MARK_CLASS.component],
      ['{{#slot:body:default}}', MJML_SOURCE_MARK_CLASS.slotDefault],
      ['{{/slot:body}}', MJML_SOURCE_MARK_CLASS.slot],
      ['{{#slot:cta}}', MJML_SOURCE_MARK_CLASS.slot],
      ['{{/slot:cta}}', MJML_SOURCE_MARK_CLASS.slot],
      ['{{/component:card}}', MJML_SOURCE_MARK_CLASS.component],
    ]);
  });

  it('skips a half-typed marker rather than marking to the end of the document', () => {
    expect(marked('{{#if rule={"field":"x"')).toEqual([]);
  });
});
