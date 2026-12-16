/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import type { EditorDoc } from '@template/ui/lib/email/emailEditorDocumentTypes';
import { fieldLabel } from '@template/ui/lib/email/fieldLabel';
import { fieldSource } from '@template/ui/lib/email/fieldSource';
import { fromEditorDoc } from '@template/ui/lib/email/fromEditorDoc';
import { isEditableTextHtml } from '@template/ui/lib/email/isEditableTextHtml';
import { parseFieldToken } from '@template/ui/lib/email/parseFieldToken';
import { plainFromEditorDoc } from '@template/ui/lib/email/plainFromEditorDoc';
import { plainToEditorHtml } from '@template/ui/lib/email/plainToEditorHtml';
import { toEditorHtml } from '@template/ui/lib/email/toEditorHtml';

const FALLBACK_SHAPE =
  '{{#if rule={"all":[{"field":"recipient.name","operator":"exists"},{"field":"recipient.name","operator":"notEmpty"}]}}}{{recipient.name}}{{else}}there{{/if}}';
const UNSUBSCRIBE =
  '{{#if rule={"field":"system.unsubscribeUrl","operator":"notEmpty"}}} <a href="{{system.unsubscribeUrl}}">Unsubscribe</a>{{/if}}';

describe('email editor html', () => {
  it('accepts simple inline markup and directives, refuses anything else', () => {
    expect(isEditableTextHtml('Hi <strong>{{recipient.name}}</strong><br/>')).toBe(true);
    expect(isEditableTextHtml(`Footer.${UNSUBSCRIBE}`)).toBe(true);
    expect(isEditableTextHtml('<span style="color:red">x</span>')).toBe(false);
    expect(isEditableTextHtml('{{#if rule={"field":"x"')).toBe(false);
  });

  it('refuses any attribute the editor would not write back, so a keystroke never drops styling', () => {
    expect(isEditableTextHtml('<p style="margin:0 0 12px 0">x</p><p>y</p>')).toBe(true);
    expect(isEditableTextHtml('<a href="https://x.y">x</a>')).toBe(true);
    expect(isEditableTextHtml('<p style="color:#555;font-size:16px">x</p>')).toBe(false);
    expect(isEditableTextHtml('<a href="https://x.y" target="_blank">x</a>')).toBe(false);
    expect(isEditableTextHtml('<a href=https://x.y>x</a>')).toBe(false);
    expect(isEditableTextHtml('<strong class="big">x</strong>')).toBe(false);
  });

  it('keeps the link and bold around a field chip, and the paragraph around a single paragraph', () => {
    const doc: EditorDoc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'emailField',
              attrs: { expr: 'sender.name', fallback: null },
              marks: [{ type: 'bold' }, { type: 'link', attrs: { href: 'https://x.y' } }],
            },
          ],
        },
      ],
    };

    expect(fromEditorDoc(doc)).toBe('<a href="https://x.y"><strong>{{sender.name}}</strong></a>');
    expect(fromEditorDoc(doc, { isWrapped: true })).toBe(
      '<p style="margin:0 0 12px 0"><a href="https://x.y"><strong>{{sender.name}}</strong></a></p>',
    );
  });

  it('turns fields into chips, the fallback shape into one chip, and other directives into opaque spans', () => {
    expect(toEditorHtml(`Welcome, ${FALLBACK_SHAPE}!`)).toBe(
      'Welcome, <span data-email-field="recipient.name" data-fallback="there"></span>!',
    );
    expect(toEditorHtml('Hi {{data.mission.name}}')).toBe(
      'Hi <span data-email-field="data.mission.name"></span>',
    );
    expect(toEditorHtml(`x${UNSUBSCRIBE}`)).toContain(
      'x<span data-email-raw="{{#if rule={&quot;field&quot;',
    );
    expect(toEditorHtml('<a href="{{recipient.portalLink}}">Open</a>')).toBe(
      '<a href="{{recipient.portalLink}}">Open</a>',
    );
  });

  it('writes an editor doc back to the source, unwrapping a single paragraph', () => {
    const doc: EditorDoc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Welcome, ' },
            { type: 'emailField', attrs: { expr: 'recipient.name', fallback: 'there' } },
            { type: 'text', text: '! ' },
            {
              type: 'text',
              text: 'Open',
              marks: [
                { type: 'link', attrs: { href: '{{recipient.portalLink}}' } },
                { type: 'bold' },
              ],
            },
            { type: 'emailRaw', attrs: { raw: UNSUBSCRIBE } },
          ],
        },
      ],
    };

    expect(fromEditorDoc(doc)).toBe(
      `Welcome, ${FALLBACK_SHAPE}! <strong><a href="{{recipient.portalLink}}">Open</a></strong>${UNSUBSCRIBE}`,
    );
  });

  it('keeps paragraphs apart and escapes text', () => {
    const doc: EditorDoc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'a < b' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'c' }] },
      ],
    };

    expect(fromEditorDoc(doc)).toBe(
      '<p style="margin:0 0 12px 0">a &lt; b</p><p style="margin:0 0 12px 0">c</p>',
    );
    expect(fromEditorDoc(doc, { isHeading: true })).toBe('a &lt; b<br />c');
  });

  it('round-trips a field through its source shape', () => {
    expect(fieldSource({ expr: 'data.mission.name', fallback: null })).toBe(
      '{{data.mission.name}}',
    );
    expect(fieldSource({ expr: 'recipient.name', fallback: 'there' })).toBe(FALLBACK_SHAPE);
  });

  it('labels a field in plain words', () => {
    expect(fieldLabel('recipient.name')).toBe('Recipient name');
    expect(fieldLabel('recipient.firstName')).toBe('Recipient first name');
    expect(fieldLabel('data.mission.name')).toBe('Mission name');
    expect(fieldLabel('data.mission.missionName')).toBe('Mission name');
    expect(fieldLabel('sender.name')).toBe('Sender name');
    expect(fieldLabel('system.unsubscribeUrl')).toBe('Email unsubscribe url');
    expect(fieldLabel('datetime data.request.lastScheduledAt tz=America/New_York')).toBe(
      'Request last scheduled at',
    );
  });

  it('keeps a subject plain: fields become chips, text is not HTML-escaped on the way back', () => {
    const subject = 'Welcome to {{sender.name}} & co <3';

    expect(plainToEditorHtml(subject)).toBe(
      '<p>Welcome to <span data-email-field="sender.name"></span> &amp; co &lt;3</p>',
    );
    expect(
      plainFromEditorDoc({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Welcome to ' },
              { type: 'emailField', attrs: { expr: 'sender.name', fallback: null } },
              { type: 'text', text: ' & co <3' },
            ],
          },
        ],
      }),
    ).toBe(subject);
  });

  it('reads a link that is exactly one field, and nothing else', () => {
    expect(parseFieldToken('{{recipient.portalLink}}')).toBe('recipient.portalLink');
    expect(parseFieldToken(' {{data.mission.url}} ')).toBe('data.mission.url');
    expect(parseFieldToken('{{ data.mission.url }}')).toBeNull();
    expect(parseFieldToken('{{else}}')).toBeNull();
    expect(parseFieldToken('https://x.y/{{recipient.uuid}}')).toBeNull();
  });
});
