import { describe, expect, it } from 'bun:test';
import { buttonsHaveLinks } from '@template/email/preflight/checks/buttonsHaveLinks';
import type { PreflightInput } from '@template/email/preflight/types';

const input = (mjml: string): PreflightInput => ({
  mjml,
  subject: 'Hello',
  html: '',
  fieldPaths: [],
  renderWarnings: [],
});

const body = (buttons: string) =>
  `<mjml><mj-body><mj-section><mj-column>${buttons}</mj-column></mj-section></mj-body></mjml>`;

describe('buttonsHaveLinks', () => {
  it('flags a button with no link, an empty link or a bare #, and accepts a token', () => {
    const bare = body('<mj-button>Go</mj-button>');
    const at = bare.indexOf('<mj-button>');

    expect(buttonsHaveLinks(input(bare))).toEqual([
      {
        code: 'button.href.missing',
        severity: 'error',
        message: 'A button has no link. Add the page it should open.',
        location: 'mjml',
        ranges: [{ from: at, to: at + '<mj-button>'.length }],
      },
    ]);
    expect(
      buttonsHaveLinks(
        input(body('<mj-button href=" ">A</mj-button><mj-button href="#">B</mj-button>')),
      ),
    ).toHaveLength(2);
    expect(
      buttonsHaveLinks(input(body('<mj-button href="{{system.unsubscribeUrl}}">Open</mj-button>'))),
    ).toEqual([]);
    expect(buttonsHaveLinks(input(body('<mj-button href="&#35;">A</mj-button>')))).toHaveLength(1);
  });

  it('skips buttons MJML does not render: commented out, inside mj-raw, or attribute defaults', () => {
    const notRendered =
      '<mjml><mj-head><mj-attributes><mj-button background-color="#000" /></mj-attributes></mj-head><mj-body><mj-section><mj-column><!-- <mj-button>old</mj-button> --><mj-raw><mj-button>raw</mj-button></mj-raw></mj-column></mj-section></mj-body></mjml>';

    expect(buttonsHaveLinks(input(notRendered))).toEqual([]);
  });

  it('takes a button link from mj-class or the mj-button default, as MJML renders it', () => {
    const withDefaults = (attributes: string, button: string) =>
      `<mjml><mj-head><mj-attributes>${attributes}</mj-attributes></mj-head><mj-body><mj-section><mj-column>${button}</mj-column></mj-section></mj-body></mjml>`;

    expect(
      buttonsHaveLinks(
        input(
          withDefaults(
            '<mj-class name="cta" href="https://x.y" />',
            '<mj-button mj-class="big cta">Go</mj-button>',
          ),
        ),
      ),
    ).toEqual([]);
    expect(
      buttonsHaveLinks(
        input(withDefaults('<mj-button href="https://x.y" />', '<mj-button>Go</mj-button>')),
      ),
    ).toEqual([]);
  });
});
