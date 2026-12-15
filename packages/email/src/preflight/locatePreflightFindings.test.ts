import { describe, expect, it } from 'bun:test';
import { locatePreflightFindings } from '@template/email/preflight/locatePreflightFindings';
import { runPreflight } from '@template/email/preflight/runPreflight';
import type { PreflightFinding, PreflightInput } from '@template/email/preflight/types';
import { emailLens } from '@template/email/rules/emailLens';
import mjml2html from 'mjml';

const DRAFT = `<mjml><mj-body><mj-section><mj-column>
<mj-text>Hi {{recipient.notAColumn}}</mj-text>
<mj-button>Go</mj-button>
<mj-image src="https://x.y/a.png" />
<mj-text>{{#if rule={"field":"recipient.notAColumn","operator":"notEmpty"}}}yes{{/if}}</mj-text>
<mj-button href="https://x.y">Fine</mj-button>
</mj-column></mj-section></mj-body></mjml>`;

const preflightInput = async (
  mjml: string,
  over: Partial<PreflightInput> = {},
): Promise<PreflightInput> => ({
  mjml,
  subject: '',
  html: (await mjml2html(mjml, { validationLevel: 'skip' })).html,
  fieldPaths: ['recipient.notAColumn'],
  renderWarnings: [],
  lens: emailLens(),
  ...over,
});

const withoutPlacement = ({ ranges: _ranges, target: _target, ...finding }: PreflightFinding) =>
  finding;
const sliceOf = (source: string) => (range: { from: number; to: number } | undefined) =>
  range ? source.slice(range.from, range.to) : null;

describe('locating preflight findings', () => {
  it('reports exactly the same findings with and without locating; only ranges and targets are added', async () => {
    const plain = await runPreflight(await preflightInput(DRAFT));
    const located = await runPreflight(
      await preflightInput(DRAFT, { draft: { mjml: DRAFT, subject: '' } }),
    );

    expect(located.findings.map(withoutPlacement)).toEqual(plain.findings.map(withoutPlacement));
    expect(located.summary).toEqual(plain.summary);
  });

  it('places each finding where it is, or on its target', async () => {
    const { findings } = await runPreflight(
      await preflightInput(DRAFT, { draft: { mjml: DRAFT, subject: '' } }),
    );
    const byCode = (code: string) => findings.filter((finding) => finding.code === code);

    expect(
      byCode('button.href.missing').map((finding) => sliceOf(DRAFT)(finding.ranges?.[0])),
    ).toEqual(['<mj-button>']);
    expect(
      byCode('image.alt.missing').map((finding) => sliceOf(DRAFT)(finding.ranges?.[0])),
    ).toEqual(['<mj-image src="https://x.y/a.png" />']);
    expect(byCode('token.unresolved')[0]?.ranges?.map(sliceOf(DRAFT))).toEqual([
      '{{recipient.notAColumn}}',
      '{{#if rule={"field":"recipient.notAColumn","operator":"notEmpty"}}}yes{{/if}}',
    ]);
    expect(byCode('subject.missing')[0]?.target).toBe('subject');
    expect(byCode('previewText.missing')[0]?.target).toBe('previewText');
    expect(byCode('unsubscribe.missing')[0]?.target).toBe('email');
  });

  it('reports the same findings when the checked mjml differs from the draft (components expanded)', async () => {
    const draft = `<mjml><mj-body>{{#component:footer}}<mj-section><mj-column><mj-button>Go</mj-button></mj-column></mj-section>{{/component:footer}}<mj-section><mj-column><mj-text>{{recipient.notAColumn}}</mj-text></mj-column></mj-section></mj-body></mjml>`;
    const expanded = draft
      .replace('{{#component:footer}}', '')
      .replace('{{/component:footer}}', '');
    const plain = await runPreflight(await preflightInput(expanded));
    const located = await runPreflight(
      await preflightInput(expanded, { draft: { mjml: draft, subject: '' } }),
    );

    expect(located.findings.map(withoutPlacement)).toEqual(plain.findings.map(withoutPlacement));
    const button = located.findings.find((finding) => finding.code === 'button.href.missing');
    expect(button?.ranges?.map(sliceOf(draft))).toEqual(['<mj-button>']);
  });

  it('locates a field read inside a nested rule and inside a datetime token', async () => {
    const draft = `<mjml><mj-body><mj-section><mj-column><mj-text>{{#if rule={"all":[{"field":"recipient.notAColumn","operator":"notEmpty"}]}}}yes{{/if}}</mj-text><mj-text>On {{datetime recipient.notAColumn}}</mj-text></mj-column></mj-section></mj-body></mjml>`;
    const { findings } = await runPreflight(
      await preflightInput(draft, { draft: { mjml: draft, subject: '' } }),
    );
    const unresolved = findings.find((finding) => finding.code === 'token.unresolved');

    expect(unresolved?.ranges?.map(sliceOf(draft))).toEqual([
      '{{#if rule={"all":[{"field":"recipient.notAColumn","operator":"notEmpty"}]}}}yes{{/if}}',
      '{{datetime recipient.notAColumn}}',
    ]);
  });

  it('places a field read through a loop binding on the token that reads it', () => {
    const draft = '<mj-text>{{#each data.missions as=m}}{{m.notAColumn}}{{/each}}</mj-text>';
    const finding: PreflightFinding = {
      code: 'token.unresolved',
      severity: 'error',
      message: 'm',
      location: 'data.missions.notAColumn',
    };

    const [located] = locatePreflightFindings([finding], {
      draft: { mjml: draft, subject: '' },
      checkedMjml: draft,
      draftFindings: [],
    });

    expect(located?.ranges?.map(sliceOf(draft))).toEqual(['{{m.notAColumn}}']);
  });

  it('points a field that is only in the subject at the subject', async () => {
    const mjml =
      '<mjml><mj-body><mj-section><mj-column><mj-text>Hi</mj-text></mj-column></mj-section></mj-body></mjml>';
    const { findings } = await runPreflight(
      await preflightInput(mjml, {
        subject: 'Hi {{recipient.notAColumn}}',
        draft: { mjml, subject: 'Hi {{recipient.notAColumn}}' },
      }),
    );

    expect(findings.find((finding) => finding.code === 'token.unresolved')?.target).toBe('subject');
  });

  it('keeps a finding email-level when it cannot be placed in the source the editor sent', () => {
    const fromExpanded: PreflightFinding = {
      code: 'button.href.missing',
      severity: 'error',
      message: 'A button has no link.',
      ranges: [{ from: 3, to: 9 }],
    };
    const unknownField: PreflightFinding = {
      code: 'token.unresolved',
      severity: 'error',
      message: 'x',
      location: 'recipient.elsewhere',
    };

    expect(
      locatePreflightFindings([fromExpanded, unknownField], {
        draft: { mjml: DRAFT, subject: '' },
        checkedMjml: `x${DRAFT}`,
        draftFindings: [],
      }),
    ).toEqual([
      { ...fromExpanded, ranges: undefined, target: 'email' },
      { ...unknownField, target: 'email' },
    ]);
  });

  it('pairs a checked button with the source button only when it is the same tag', () => {
    const finding: PreflightFinding = {
      code: 'button.href.missing',
      severity: 'error',
      message: 'm',
      ranges: [{ from: 2, to: 13 }],
    };
    const sameTag = { ...finding, ranges: [{ from: 0, to: 11 }] };
    const context = { checkedMjml: 'xx<mj-button>' };

    expect(
      locatePreflightFindings([finding], {
        ...context,
        draft: { mjml: '<mj-button>', subject: '' },
        draftFindings: [sameTag],
      }),
    ).toEqual([sameTag]);
    expect(
      locatePreflightFindings([finding], {
        ...context,
        draft: { mjml: '<mj-button css-class="a">', subject: '' },
        draftFindings: [{ ...finding, ranges: [{ from: 0, to: 25 }] }],
      })[0]?.target,
    ).toBe('email');
  });
});
