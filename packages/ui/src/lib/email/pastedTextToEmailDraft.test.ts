/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { expect, it } from 'bun:test';
import { pastedTextToEmailDraft } from '@template/ui/lib/email/pastedTextToEmailDraft';

it('imports plain text into an unsaved draft, retaining only known placeholders', () => {
  const draft = pastedTextToEmailDraft(
    'Subject: Welcome\r\nPreview text: Hello\r\n\r\nHi {{recipient.name}}!\n<em>Hi</em> {{unknown.name}}\n\n![Our "team"](https://example.org/team.png)',
    new Set(['recipient.name']),
  );
  expect(draft.subject).toBe('Welcome');
  expect(draft.mjml).toContain('<mj-preview>Hello</mj-preview>');
  expect(draft.mjml).toContain('{{recipient.name}}');
  expect(draft.mjml).toContain('<br />&lt;em&gt;');
  expect(draft.mjml).toContain(
    '<mj-image src="https://example.org/team.png" alt="Our &quot;team&quot;" />',
  );
  expect(draft.unknownFields).toEqual(['{{unknown.name}}']);
  expect(draft.mjml).not.toContain('{{unknown.name}}');
});
it('keeps an existing subject and treats unsafe image markup as text', () => {
  const draft = pastedTextToEmailDraft(
    'Subject: Replace me\n\n![bad](javascript:alert(1))',
    new Set(),
    'Saved',
  );
  expect(draft.subject).toBe('Saved');
  expect(draft.mjml).not.toContain('<mj-image');
});

it('cannot activate nested or conditional syntax in a pasted header or body', () => {
  const input = '{{{{recipient.name}}}} {{#if rule={"field":"recipient.name"}}}';
  const draft = pastedTextToEmailDraft(
    'Subject: ' + input + '\n\nPreview: ' + input + '\n\n' + input,
    new Set(),
  );
  expect(draft.subject).not.toContain('{{');
  expect(draft.mjml).not.toContain('{{');
  expect(draft.mjml).toContain('<mj-preview>');
});
