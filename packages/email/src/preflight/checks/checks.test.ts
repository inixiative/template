import { describe, expect, it } from 'bun:test';
import { imagesHaveAlt } from '@template/email/preflight/checks/imagesHaveAlt';
import { previewTextPresent } from '@template/email/preflight/checks/previewTextPresent';
import { spamTriggerPhrases } from '@template/email/preflight/checks/spamTriggerPhrases';
import { subjectPresent } from '@template/email/preflight/checks/subjectPresent';
import { unresolvedLensPaths } from '@template/email/preflight/checks/unresolvedLensPaths';
import { unsubscribeLinkPresent } from '@template/email/preflight/checks/unsubscribeLinkPresent';
import {
  PREFLIGHT_CODE,
  PREFLIGHT_CODE_SPECS,
  type PreflightInput,
} from '@template/email/preflight/types';
import { visibleText } from '@template/email/preflight/visibleText';
import { emailLens } from '@template/email/rules/emailLens';

const input = (over: Partial<PreflightInput> = {}): PreflightInput => ({
  mjml: '<mjml><mj-body></mj-body></mjml>',
  subject: 'Hello',
  html: '<html><body><p>Hi</p></body></html>',
  fieldPaths: [],
  renderWarnings: [],
  ...over,
});

const surface = () => emailLens();

describe('preflight checks', () => {
  it('flags a blank rendered subject as an error', () => {
    expect(subjectPresent(input({ subject: '   ' }))).toEqual([
      {
        code: 'subject.missing',
        severity: 'error',
        message: 'The email renders with no subject.',
        location: 'subject',
      },
    ]);
    expect(subjectPresent(input())).toEqual([]);
  });

  it('flags composed MJML with no preview text in its head, an empty or commented-out <mj-preview> included', () => {
    expect(previewTextPresent(input())[0]?.code).toBe('previewText.missing');
    expect(
      previewTextPresent(
        input({
          mjml: '<mjml><mj-head><!-- <mj-preview>Commented out</mj-preview> --></mj-head></mjml>',
        }),
      )[0]?.code,
    ).toBe('previewText.missing');
    expect(
      previewTextPresent(
        input({ mjml: '<mjml><mj-head><mj-preview> </mj-preview></mj-head></mjml>' }),
      )[0]?.code,
    ).toBe('previewText.missing');
    expect(
      previewTextPresent(
        input({ mjml: '<mjml><mj-head><mj-preview>Peek</mj-preview></mj-head></mjml>' }),
      ),
    ).toEqual([]);
  });

  it('looks for an unsubscribe link in the rendered anchors, wherever it came from', () => {
    expect(unsubscribeLinkPresent(input())[0]?.code).toBe('unsubscribe.missing');
    expect(
      unsubscribeLinkPresent(
        input({
          html: '<table><tr><td><a href="https://example.com/unsubscribe">Opt out</a></td></tr></table>',
        }),
      ),
    ).toEqual([]);
    expect(
      unsubscribeLinkPresent(input({ html: '<p>See https://example.com/unsubscribe</p>' }))[0]
        ?.code,
    ).toBe('unsubscribe.missing');
  });

  it('reports each MJML and HTML source image without alt text with its source range', () => {
    const mjml = [
      '<mjml><mj-head><mj-attributes><img src="https://cdn.example/head.png" /></mj-attributes></mj-head>',
      '<mj-body><mj-section><mj-column>',
      '<mj-image src="https://cdn.example/a.png" alt="A" />',
      '<mj-image src="https://cdn.example/b.png" />',
      '<mj-carousel><mj-carousel-image src="https://cdn.example/c.png" alt="  " /></mj-carousel>',
      '<mj-social><mj-social-element name="github" src="  " /></mj-social>',
      '<mj-text><img src="https://cdn.example/d.png"></mj-text>',
      '<mj-raw><img src="https://cdn.example/raw.png"></mj-raw>',
      '</mj-column></mj-section></mj-body></mjml>',
    ].join('');
    const findings = imagesHaveAlt(input({ mjml }));
    expect(findings.map((finding) => finding.location)).toEqual([
      'https://cdn.example/b.png',
      'https://cdn.example/c.png',
      'github',
      'https://cdn.example/d.png',
      'https://cdn.example/raw.png',
    ]);
    expect(
      imagesHaveAlt(
        input({ mjml: '<mjml><mj-body /><img src="https://cdn.example/after.png"></mjml>' }),
      ),
    ).toEqual([]);
    expect(
      findings.map((finding) =>
        finding.ranges?.[0] ? mjml.slice(finding.ranges[0].from, finding.ranges[0].to) : null,
      ),
    ).toEqual([
      '<mj-image src="https://cdn.example/b.png" />',
      '<mj-carousel-image src="https://cdn.example/c.png" alt="  " />',
      '<mj-social-element name="github" src="  " />',
      '<img src="https://cdn.example/d.png">',
      '<img src="https://cdn.example/raw.png">',
    ]);
    expect(
      findings.every(
        (finding) => finding.code === 'image.alt.missing' && finding.severity === 'warning',
      ),
    ).toBe(true);
  });

  it('ignores commented-out images', () => {
    const mjml = `<mjml>
      <mj-body><mj-section><mj-column>
        <mj-image src="https://cdn.example/present.png" alt="Logo" />
        <!-- <mj-image src="https://cdn.example/commented.png" /> -->
      </mj-column></mj-section></mj-body>
    </mjml>`;

    expect(imagesHaveAlt(input({ mjml }))).toEqual([]);
  });

  it('asks the lens whether each field path resolves, and is silent without a lens', () => {
    const findings = unresolvedLensPaths(
      input({ fieldPaths: ['recipient.name', 'recipient.not_a_field'], lens: surface() }),
    );
    expect(
      findings
        .filter((finding) => finding.code === 'token.unresolved')
        .map((finding) => finding.location),
    ).toEqual(['recipient.not_a_field']);
    expect(unresolvedLensPaths(input({ fieldPaths: ['recipient.not_a_field'] }))).toEqual([]);
  });

  it('uses the requested severity when the supplied lens cannot resolve a path', () => {
    const findings = unresolvedLensPaths(
      input({
        fieldPaths: ['recipient.nickname'],
        lens: surface(),
        tokenUnresolvedSeverity: 'warning',
      }),
    );

    expect(findings).toEqual([
      {
        code: 'token.unresolved',
        severity: 'warning',
        message:
          "{{recipient.nickname}} does not resolve for this template's recipient, sender or data.",
        location: 'recipient.nickname',
      },
    ]);
  });

  it('reports a path beneath a Json field as token.opaque', () => {
    const findings = unresolvedLensPaths(
      input({ fieldPaths: ['data.mission.uuid'], lens: surface() }),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.code).toBe('token.opaque');
    expect(findings[0]?.severity).toBe('warning');
  });

  it('flags spam-trigger phrases in the subject and in visible body text only', () => {
    const html =
      '<style>.x{content:"act now"}</style><p>Buy now, it is <b>risk-free</b>!</p><script>var s="winner"</script>';
    const findings = spamTriggerPhrases(input({ subject: 'URGENT: winner inside', html }));
    expect(findings.map((finding) => [finding.location, finding.message])).toEqual([
      ['subject', '"winner" is a common spam-filter trigger.'],
      ['subject', '"urgent" is a common spam-filter trigger.'],
      ['body', '"risk-free" is a common spam-filter trigger.'],
      ['body', '"buy now" is a common spam-filter trigger.'],
    ]);
  });

  it('decodes entities and drops scripts and styles when extracting visible text', () => {
    expect(
      visibleText('<style>p{}</style><p>Hello&nbsp;<b>there</b> &amp; you</p><script>1</script>'),
    ).toBe('Hello there & you');
  });

  it('lists every PREFLIGHT_CODE in PREFLIGHT_CODE_SPECS without duplicates', () => {
    const specCodes = PREFLIGHT_CODE_SPECS.map((spec) => spec.code);
    expect(new Set(specCodes).size).toBe(specCodes.length);
    expect(new Set(specCodes)).toEqual(new Set(Object.values(PREFLIGHT_CODE)));
  });
});
