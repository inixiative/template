/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import { emailTemplateFormState } from '@template/ui/lib/email/emailTemplateFormState';
import type { EmailTemplateListRow } from '@template/ui/lib/email/emailTemplateListRow';
import { EMPTY_EMAIL_TEMPLATE_FORM_STATE } from '@template/ui/lib/email/emptyEmailTemplateFormState';
import { isSameEmailTemplateDraftContent } from '@template/ui/lib/email/isSameEmailTemplateDraftContent';

const saved = {
  id: 'tpl-1',
  name: 'Welcome',
  slug: 'welcome',
  locale: 'en',
  kind: 'activity' as const,
  subject: 'Hi',
  mjml: '<mjml />',
};

describe('emailTemplateFormState', () => {
  it('keeps only the fields the form edits', () => {
    expect(emailTemplateFormState({ ...saved, ownership: 'own' } as EmailTemplateListRow)).toEqual(
      saved,
    );
  });

  it('starts a new draft as an activity email with a writable skeleton', () => {
    expect(EMPTY_EMAIL_TEMPLATE_FORM_STATE.kind).toBe('activity');
    expect(EMPTY_EMAIL_TEMPLATE_FORM_STATE.mjml).toContain('<mj-text>');
  });
});

describe('isSameEmailTemplateDraftContent', () => {
  it('ignores the row identity and locale, which the editor does not change', () => {
    expect(isSameEmailTemplateDraftContent(saved, { ...saved, id: 'other', locale: 'fr' })).toBe(
      true,
    );
  });

  it('notices an edit to any written field', () => {
    for (const field of ['name', 'slug', 'subject', 'mjml'] as const) {
      expect(isSameEmailTemplateDraftContent(saved, { ...saved, [field]: 'changed' })).toBe(false);
    }
    expect(isSameEmailTemplateDraftContent(saved, { ...saved, kind: 'marketing' })).toBe(false);
  });
});
