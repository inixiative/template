/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { canToggleSlotDefault } from '@template/ui/lib/email/canToggleSlotDefault';
import { canWrapAsSlot } from '@template/ui/lib/email/canWrapAsSlot';
import { editorContextAt } from '@template/ui/lib/email/editorContextAt';
import { toggleSlotDefault } from '@template/ui/lib/email/toggleSlotDefault';

const at = (doc: string, marker: string) => editorContextAt(doc, doc.indexOf(marker));

describe('editorContextAt (selection-toolbar gating)', () => {
  it('reports nothing in a bare template body', () => {
    const doc = '<mjml><mj-text>HERE</mj-text></mjml>';

    expect(at(doc, 'HERE')).toEqual({
      componentSlug: null,
      slotName: null,
      isSlotDefault: false,
      slotMarker: null,
    });
  });

  it('reports the component whose body the caret is in', () => {
    const doc = '{{#component:cta-card}}HERE{{/component:cta-card}}';

    expect(at(doc, 'HERE').componentSlug).toBe('cta-card');
  });

  it('reports the innermost component when refs nest', () => {
    const doc =
      '{{#component:outer}}A{{#component:inner}}HERE{{/component:inner}}B{{/component:outer}}';

    expect(at(doc, 'HERE').componentSlug).toBe('inner');
    expect(at(doc, 'B').componentSlug).toBe('outer');
  });

  it('separates a component-owned :default slot from a caller override', () => {
    const owned = '{{#component:card}}{{#slot:body:default}}HERE{{/slot:body}}{{/component:card}}';
    const override = '{{#component:card}}{{#slot:body}}HERE{{/slot:body}}{{/component:card}}';

    expect(at(owned, 'HERE')).toMatchObject({ slotName: 'body', isSlotDefault: true });
    expect(at(override, 'HERE')).toMatchObject({ slotName: 'body', isSlotDefault: false });
  });

  it('closes the region once the caret is past the closing tag', () => {
    const doc = '{{#component:card}}A{{/component:card}}HERE';

    expect(at(doc, 'HERE').componentSlug).toBeNull();
  });

  it('survives a half-typed tag instead of throwing', () => {
    const doc = '{{#component:card}}{{#slot:bo';

    expect(() => editorContextAt(doc, doc.length)).not.toThrow();
    expect(editorContextAt(doc, doc.length).componentSlug).toBe('card');
  });

  it('ignores a stray close rather than unwinding the whole stack', () => {
    const doc = '{{#component:card}}{{/slot:ghost}}HERE{{/component:card}}';

    expect(at(doc, 'HERE').componentSlug).toBe('card');
  });

  describe('toggleSlotDefault', () => {
    it('rewrites the marker the caret is in, not the first one that matches', () => {
      const doc =
        '{{#component:card}}{{#slot:body}}one{{/slot:body}}{{/component:card}}' +
        '{{#component:card}}{{#slot:body}}TWO{{/slot:body}}{{/component:card}}';

      const result = toggleSlotDefault(doc, editorContextAt(doc, doc.indexOf('TWO')));

      expect(result).toBe(
        '{{#component:card}}{{#slot:body}}one{{/slot:body}}{{/component:card}}' +
          '{{#component:card}}{{#slot:body:default}}TWO{{/slot:body}}{{/component:card}}',
      );
    });

    it('round-trips a marker back to an override', () => {
      const doc = '{{#component:card}}{{#slot:body:default}}HERE{{/slot:body}}{{/component:card}}';

      const off = toggleSlotDefault(doc, editorContextAt(doc, doc.indexOf('HERE')));

      expect(off).toBe('{{#component:card}}{{#slot:body}}HERE{{/slot:body}}{{/component:card}}');
      expect(toggleSlotDefault(off, editorContextAt(off, off.indexOf('HERE')))).toBe(doc);
    });

    it('leaves the document alone when there is no slot at the caret', () => {
      const doc = '<mj-text>HERE</mj-text>';

      expect(toggleSlotDefault(doc, editorContextAt(doc, doc.indexOf('HERE')))).toBe(doc);
    });
  });

  describe('gates', () => {
    it('allows wrapping a slot only inside a component', () => {
      expect(canWrapAsSlot(editorContextAt('{{#component:card}}HERE', 19))).toBe(true);
      expect(canWrapAsSlot(editorContextAt('<mj-text>HERE</mj-text>', 9))).toBe(false);
    });

    it('allows toggling :default only on a slot that has an owning component', () => {
      const inSlot =
        '{{#component:card}}{{#slot:body:default}}HERE{{/slot:body}}{{/component:card}}';
      const inComponentBody = '{{#component:card}}HERE{{/component:card}}';

      expect(canToggleSlotDefault(editorContextAt(inSlot, inSlot.indexOf('HERE')))).toBe(true);
      expect(
        canToggleSlotDefault(editorContextAt(inComponentBody, inComponentBody.indexOf('HERE'))),
      ).toBe(false);
    });
  });
});
