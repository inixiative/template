/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { test } from './story';

const invitation = (page: Page) => {
  const dialog = page.getByRole('dialog', { name: 'Invite User to Organization' });
  return {
    dialog,
    opener: page.getByRole('button', { name: 'Invite member' }),
    close: dialog.getByRole('button', { name: 'Close' }),
    email: dialog.getByLabel('Email Address'),
    role: dialog.getByRole('combobox', { name: 'Role' }),
    undo: dialog.getByRole('button', { name: 'Undo' }),
    cancel: dialog.getByRole('button', { name: 'Cancel' }),
    send: dialog.getByRole('button', { name: 'Send Invitation' }),
  };
};

const tabPastEdge = async (page: Page, key: 'Tab' | 'Shift+Tab') => {
  await page.keyboard.press(key);
  // why: Chromium can visit browser chrome before returning to the document.
  if (!(await page.evaluate(() => document.hasFocus()))) await page.keyboard.press(key);
};

for (const width of [375, 1280]) {
  test(`keyboard focus skips the page behind the invitation and returns to the opener at ${width}`, async ({
    page,
    openStory,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    const { opener, dialog, close, email, role, undo, cancel, send } = invitation(page);
    await openStory('invitation--members', opener);
    await page.getByRole('checkbox', { name: 'Preview space theme' }).press('Tab');
    await expect(opener).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(email).toBeFocused();
    await expect(send).toBeDisabled();
    await email.fill('maya@example.invalid');
    await expect(page.locator('[inert] section[aria-label="Member invitation"]')).toBeAttached();
    for (const field of [role, undo, cancel, send]) {
      await page.keyboard.press('Tab');
      await expect(field).toBeFocused();
    }
    await tabPastEdge(page, 'Tab');
    await expect(close).toBeFocused();
    await tabPastEdge(page, 'Shift+Tab');
    await expect(send).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(email).toHaveValue('maya@example.invalid');
    await close.press('Enter');
    await expect(opener).toBeFocused();
    await opener.click();
    await expect(email).toHaveValue('maya@example.invalid');
    await cancel.click();
    await expect(dialog).toBeHidden();
    await opener.click();
    await expect(email).toBeFocused();
    await expect(email).toHaveValue('');
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
  });
}

test('invalid email stays editable and saving prevents dismissal', async ({ page, openStory }) => {
  const { opener, dialog, email, cancel, close, send } = invitation(page);
  await openStory('invitation--members', opener);
  await opener.click();
  await email.fill('invalid');
  await send.click();
  await expect(email).toBeFocused();
  await expect(send).toBeEnabled();
  await email.fill('maya@example.invalid');
  await send.click();
  await expect(dialog.getByRole('button', { name: 'Sending…' })).toBeDisabled();
  await expect(cancel).toBeDisabled();
  await expect(close).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();
  await expect(email).toHaveValue('maya@example.invalid');
});

for (const theme of ['light', 'dark'] as const) {
  test(`${theme} app and space colors reach the dialog`, async ({ page, openStory }) => {
    const { opener, email, send, cancel } = invitation(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openStory('invitation--members', opener, theme);
    const toggle = page.getByRole('checkbox', { name: 'Preview space theme' });
    await expect(page.locator('html.dark')).toHaveCount(theme === 'dark' ? 1 : 0);
    const color = () =>
      opener.evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((animation) => animation.finished));
        return getComputedStyle(el).backgroundColor;
      });
    const appColor = await color();
    expect(appColor).not.toBe('rgba(0, 0, 0, 0)');
    for (const branded of [false, true]) {
      await toggle.setChecked(branded);
      if (branded) await expect.poll(color).not.toBe(appColor);
      const current = await color();
      await opener.press('Enter');
      await email.fill('maya@example.invalid');
      await expect(send).toHaveCSS('background-color', current);
      const result = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
      expect(result.violations).toEqual([]);
      await cancel.click();
      await expect(opener).toBeFocused();
    }
    await toggle.uncheck();
    await expect(opener).toHaveCSS('background-color', appColor);
  });
}
