/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { enclosingLoopBindings } from '@template/ui/lib/email/enclosingLoopBindings';
import { loopBindingFor } from '@template/ui/lib/email/loopBindingFor';
import { loopBindingRejection } from '@template/ui/lib/email/loopBindingRejection';
import { loopBindingRejectionMessage } from '@template/ui/lib/email/loopBindingRejectionMessage';
import { loopMarkers } from '@template/ui/lib/email/loopMarkers';
import { suggestedLoopBindingName } from '@template/ui/lib/email/suggestedLoopBindingName';
import { wrapInEaches } from '@template/ui/lib/email/wrapInEaches';

describe('loop binding rules', () => {
  describe('enclosingLoopBindings', () => {
    it('reports the bindings open at the caret, innermost last', () => {
      const doc =
        '{{#each data.missions as=mission}}A{{#each mission.rewards as=reward}}B{{/each}}C{{/each}}';

      expect(enclosingLoopBindings(doc, doc.indexOf('B'))).toEqual(['mission', 'reward']);
      expect(enclosingLoopBindings(doc, doc.indexOf('C'))).toEqual(['mission']);
    });

    it('treats index= as a binding too, since it occupies the same namespace', () => {
      const doc = '{{#each data.missions as=mission index=position}}HERE{{/each}}';

      expect(enclosingLoopBindings(doc, doc.indexOf('HERE'))).toEqual(['mission', 'position']);
    });

    it('reports nothing outside any loop', () => {
      const doc = '{{#each data.missions as=mission}}A{{/each}}TAIL';

      expect(enclosingLoopBindings(doc, doc.indexOf('TAIL'))).toEqual([]);
    });

    it('sees the binding past a filter= payload', () => {
      const doc = '{{#each recipient.missions filter={"a":{"b":1}} as=mission}}HERE{{/each}}';

      expect(enclosingLoopBindings(doc, doc.indexOf('HERE'))).toEqual(['mission']);
    });

    it('does not throw on a half-typed marker, and treats the loop as not yet open', () => {
      const doc = '{{#each data.missions as=mis';

      expect(() => enclosingLoopBindings(doc, doc.length)).not.toThrow();
      expect(enclosingLoopBindings(doc, doc.length)).toEqual([]);
    });

    it('counts the caret parked immediately inside the open marker as in scope', () => {
      const doc = '{{#each data.missions as=mission}}{{/each}}';

      expect(enclosingLoopBindings(doc, doc.indexOf('{{/each}}'))).toEqual(['mission']);
    });

    it('ignores a sibling loop that closed before the caret', () => {
      const doc = '{{#each a.xs as=x}}1{{/each}}{{#each b.ys as=y}}HERE{{/each}}';

      expect(enclosingLoopBindings(doc, doc.indexOf('HERE'))).toEqual(['y']);
    });
  });

  describe('loopBindingRejection', () => {
    it('accepts a plain identifier', () => {
      expect(loopBindingRejection('mission', [])).toBeNull();
    });

    it('rejects names the engine reserves, so the editor and save agree', () => {
      expect(loopBindingRejection('recipient', [])).toBe('reserved');
      expect(loopBindingRejection('data', [])).toBe('reserved');
      expect(loopBindingRejection('system', [])).toBe('reserved');
      expect(loopBindingRejection('each', [])).toBe('reserved');
    });

    it('rejects identifiers outside the locked alphabet', () => {
      expect(loopBindingRejection('2fast', [])).toBe('malformed');
      expect(loopBindingRejection('Mission', [])).toBe('malformed');
      expect(loopBindingRejection('my_binding', [])).toBe('malformed');
    });

    it('rejects shadowing an enclosing loop', () => {
      expect(loopBindingRejection('mission', ['mission'])).toBe('shadows-enclosing');
    });

    it('explains each rejection differently, since the fixes differ', () => {
      const reasons = (['empty', 'malformed', 'reserved', 'shadows-enclosing'] as const).map(
        (rejection) => loopBindingRejectionMessage(rejection, 'mission'),
      );

      expect(new Set(reasons).size).toBe(reasons.length);
    });
  });

  describe('suggestedLoopBindingName', () => {
    it('drops the trailing plural from the last segment', () => {
      expect(suggestedLoopBindingName('data.missions', [])).toBe('mission');
    });

    it('kebab-cases, because lens paths are camelCase and the binding alphabet is not', () => {
      expect(suggestedLoopBindingName('recipient.fanMissions', [])).toBe('fan-mission');
    });

    it('offers nothing rather than a name that would be rejected', () => {
      expect(suggestedLoopBindingName('data.datas', [])).toBe('');
      expect(suggestedLoopBindingName('data.missions', ['mission'])).toBe('');
    });
  });

  describe('loopBindingFor', () => {
    it('derives the same name as the interactive suggestion', () => {
      expect(loopBindingFor('fanMissions', new Set())).toBe('fan-mission');
    });

    it('falls back to a legal name rather than nothing, since no author is watching', () => {
      expect(loopBindingFor('datas', new Set())).toBe('item');
    });

    it('suffixes on collision with an enclosing frame', () => {
      expect(loopBindingFor('missions', new Set(['mission']))).toBe('mission2');
      expect(loopBindingFor('missions', new Set(['mission', 'mission2']))).toBe('mission3');
    });
  });

  it('builds the marker pair with the engine constants, not a hand-written string', () => {
    expect(loopMarkers('data.missions', 'mission')).toEqual({
      open: '{{#each data.missions as=mission}}',
      close: '{{/each}}',
    });
  });

  it('wraps a token in its whole loop chain, outermost first', () => {
    expect(
      wrapInEaches(
        [
          { eachPath: 'recipient.fanMissions', binding: 'fan-mission' },
          { eachPath: 'fan-mission.rewards', binding: 'reward' },
        ],
        '{{reward.amount}}',
      ),
    ).toBe(
      '{{#each recipient.fanMissions as=fan-mission}}{{#each fan-mission.rewards as=reward}}' +
        '{{reward.amount}}{{/each}}{{/each}}',
    );
  });
});

describe('enclosingLoopBindings — Macroscope round 1', () => {
  it('keeps the outer binding when a NESTED marker is unterminated', () => {
    const doc = '{{#each data.items as=item}}HERE{{#each item.subs as=';

    expect(enclosingLoopBindings(doc, doc.indexOf('HERE'))).toEqual(['item']);
  });

  it('keeps the binding of a loop whose own {{/each}} is not typed yet', () => {
    const doc = '{{#each data.items as=item}}HERE';

    expect(enclosingLoopBindings(doc, doc.indexOf('HERE'))).toEqual(['item']);
  });
});
