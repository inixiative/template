/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { expect } from '@playwright/test';
import { test } from './story';

const story = 'email-drafts--email-drafts';

test('insert an authorized field and keep each draft through navigation and a delayed save', async ({
  page,
  openStory,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const welcome = button('Welcome');
  const digest = button('Weekly digest');
  const subject = page.getByRole('textbox', { name: 'Subject' });
  const body = page.getByRole('textbox', { name: 'MJML body' });
  const picker = page.getByRole('combobox', { name: 'Insert field' });
  const search = page.getByRole('combobox', { name: 'Search options' });
  const recipientName = page.getByRole('option', { name: /Recipient.*name/i });
  const drafts = page.getByText('Draft', { exact: true });
  const save = button('Save');
  const clear = button('Clear');
  const source = page.getByRole('tab', { name: 'MJML' });
  await openStory(story, source);
  await source.click();
  const initialSubject = await subject.inputValue();
  const initialBody = await body.inputValue();
  expect(initialBody).toContain('Hello there');
  const snippet = '{{recipient.name}}';
  const editedBody = initialBody.replace('Hello there', `Hello ${snippet}`);
  const caret = editedBody.indexOf(snippet) + snippet.length;
  await body.focus();
  await body.evaluate((el: HTMLTextAreaElement) => {
    const start = el.value.indexOf('there');
    el.setSelectionRange(start, start + 'there'.length);
  });
  await body.press('Tab');
  await expect(picker).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(search).toBeFocused();
  await search.fill('name');
  await expect(page.getByRole('option', { name: /Data.*name/i })).toBeVisible();
  await expect(recipientName).toBeVisible();
  await expect(body).toHaveValue(initialBody);
  await expect(drafts).toHaveCount(0);
  await expect(search).toHaveAttribute('aria-activedescendant', /.+/);
  const id = await recipientName.getAttribute('id');
  if ((await search.getAttribute('aria-activedescendant')) !== id) await search.press('ArrowDown');
  await expect(search).toHaveAttribute('aria-activedescendant', id ?? '');
  await search.press('Enter');
  await expect(body).toHaveValue(editedBody);
  await expect(body).toBeFocused();
  await expect(body).toHaveJSProperty('selectionStart', caret);
  await expect(body).toHaveJSProperty('selectionEnd', caret);
  await expect(welcome).toContainText('Draft');

  await digest.press('Enter');
  await source.click();
  const digestSubject = await subject.inputValue();
  await picker.press('Enter');
  await search.fill('recipient');
  await expect(page.getByRole('option', { name: /Recipient.*email/i })).toBeVisible();
  await expect(recipientName).toHaveCount(0);
  await search.press('Escape');
  await subject.fill('This week in review');
  await expect(drafts).toHaveCount(2);
  await welcome.press('Enter');
  await expect(body).toHaveValue(editedBody);
  await digest.press('Enter');
  await expect(subject).toHaveValue('This week in review');
  await clear.press('Enter');
  await expect(subject).toHaveValue(digestSubject);
  await expect(digest).not.toContainText('Draft');
  await expect(welcome).toContainText('Draft');

  await welcome.press('Enter');
  await expect(body).toHaveValue(editedBody);
  await save.press('Enter');
  await expect(save).toBeDisabled();
  await expect(clear).toBeDisabled();
  await subject.fill('Changed while saving');
  await button('Complete save').press('Enter');
  await expect(save).toBeEnabled();
  await expect(subject).toHaveValue('Changed while saving');
  await expect(welcome).toContainText('Draft');
  await clear.press('Enter');
  await expect(subject).toHaveValue(initialSubject);
  await expect(body).toHaveValue(editedBody);
  await expect(drafts).toHaveCount(0);
  await expect(save).toBeDisabled();
});

test('leaving the story discards unfinished edits', async ({ page, openStory }) => {
  const subject = page.getByRole('textbox', { name: 'Subject' });
  await openStory(story, subject);
  const original = await subject.inputValue();
  await subject.fill('Unfinished edit');
  await expect(page.getByText('Draft', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Welcome', exact: true }).press('f');
  const tree = page.getByRole('tree');
  await tree.getByText('Invitation', { exact: true }).click();
  await tree.getByRole('link', { name: 'Members' }).click();
  await expect(page.getByRole('button', { name: 'Invite member' })).toBeVisible();
  await page.goBack();
  await expect(subject).toHaveValue(original);
  await expect(page.getByText('Draft', { exact: true })).toHaveCount(0);
});

test('choosing a field before positioning the cursor explains how to insert it', async ({
  page,
  openStory,
}) => {
  const body = page.getByRole('textbox', { name: 'MJML body' });
  const source = page.getByRole('tab', { name: 'MJML' });
  await openStory(story, source);
  await source.click();
  const original = await body.inputValue();
  await page.getByRole('combobox', { name: 'Insert field' }).click();
  await page.getByRole('option', { name: /Recipient.*name/i }).click();
  await expect(body).toBeFocused();
  await expect(body).toHaveValue(original);
  await expect(page.getByRole('status')).toContainText(
    'Place the cursor in the body and choose the field again',
  );
  await expect(page.getByText('Draft', { exact: true })).toHaveCount(0);
});

test('caret moves split undo steps and history follows the document across modes', async ({
  page,
  openStory,
}) => {
  const first = page.getByRole('button', { name: /Text Hello there/ });
  await openStory(story, first);
  await first.click();
  const content = page.getByRole('textbox', { name: 'Content' });
  await content.fill('Hello Maya');
  await content.press('Home');
  await content.press('X');
  await expect(content).toHaveValue('XHello Maya');
  await content.press('Control+z');
  await expect(content).toHaveValue('Hello Maya');
  await content.press('Control+Shift+z');
  await content.press('Y');
  await content.press('Control+z');
  await expect(content).toHaveValue('XHello Maya');
  await page.getByRole('tab', { name: 'MJML' }).click();
  const source = page.getByRole('textbox', { name: 'MJML body' });
  await expect(source).toBeFocused();
  await source.press('Z');
  await expect(source).toHaveValue(/<mj-text>ZXHello Maya<\/mj-text>/);
  await source.press('Control+z');
  await source.press('Control+z');
  await expect(source).toHaveValue(/<mj-text>Hello Maya<\/mj-text>/);
  await page.getByRole('tab', { name: 'Visual' }).click();
  await expect(content).toHaveValue('Hello Maya');
});
