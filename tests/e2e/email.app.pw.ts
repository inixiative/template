/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import test, { type Page, type Request } from '@playwright/test';
import { gate } from '../../packages/db/src/test/gate';

const { expect } = test;

const editor = (page: Page) => ({
  subject: page.getByRole('textbox', { name: 'Subject' }),
  body: page.getByRole('textbox', { name: 'MJML body' }),
  picker: page.getByRole('combobox', { name: 'Insert field' }),
  save: page.getByRole('button', { name: 'Save', exact: true }),
  clear: page.getByRole('button', { name: 'Clear', exact: true }),
  draft: page.getByText('Draft', { exact: true }),
  preview: page.getByRole('region', { name: 'Email preview' }),
  findings: page.getByRole('list', { name: 'Preview findings' }),
  rendered: page.frameLocator('iframe[title="Email preview"]').locator('body'),
});

const switchTo = async (page: Page, name: string) => {
  await page
    .getByRole('complementary')
    .getByRole('button', { name: / (user|organization|space)$/i })
    .click();
  await page.getByRole('menuitem', { name, exact: true }).click();
  await expect(page.getByRole('complementary').getByRole('button', { name })).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  const email = `maya-${randomUUID()}@example.invalid`;
  const password = randomUUID();
  execFileSync('bun', ['--no-env-file', 'tests/e2e/fixtures/email.ts'], {
    env: { ...process.env, E2E_EMAIL: email, E2E_PASSWORD: password },
  });
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log In', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Personal user' })).toBeVisible();
});

const openTemplates = async (page: Page) => {
  await page.getByRole('button', { name: 'Expand Communications' }).click();
  await page.getByRole('button', { name: 'Email templates' }).click();
  await expect(page).toHaveURL(/communications\/emailTemplates/);
};

test.describe('Organization email templates', () => {
  test.beforeEach(async ({ page }) => {
    await switchTo(page, 'North Studio');
    await openTemplates(page);
    await page.getByRole('button', { name: /^Welcome en/ }).click();
    await expect(editor(page).rendered).toContainText('Welcome to North Studio.');
  });

  test('uses one MJML document across modes and keeps sample values out of saves', async ({
    page,
  }, info) => {
    const { body, rendered, save, draft } = editor(page);
    const tab = (name: string) => page.getByRole('tab', { name, exact: true });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const shot = async (name: string) =>
      page.screenshot({ path: info.outputPath(`builder-${name}.png`), animations: 'disabled' });
    await page.setViewportSize({ width: 1660, height: 1170 });
    const recipient = page.getByRole('textbox', { name: /Recipient → name/i });
    const content = page.getByRole('textbox', { name: 'Content', exact: true });
    await tab('Sample data').click();
    await expect(recipient).toHaveValue('Sample Recipient');
    await recipient.fill('Maya');
    await expect(draft).toHaveCount(0);
    await expect(save).toBeDisabled();
    await button('Collapse preview').click();
    await page.getByRole('button', { name: /^Weekly digest/ }).click();
    await button('Open preview').click();
    await expect(recipient).toHaveValue('Sample Recipient');
    await page.getByRole('button', { name: /^Welcome en/ }).click();
    await expect(recipient).toHaveValue('Maya');
    await tab('Preview').click();
    await expect(rendered).toContainText('Hello there');
    await shot('palette');
    await page.getByRole('button', { name: /Text Hello there/ }).click();
    await content.fill('Hello {{recipient.name}}');
    await expect(rendered).toContainText('Hello Maya');
    await button('Divider').click();
    await expect(rendered.locator('hr, p[style*="border-top"]')).toHaveCount(1);
    const divider = page.getByRole('button', { name: 'Divider', pressed: true });
    const message = page.getByRole('button', { name: /Text Welcome to North Studio/ });
    await divider.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await divider.dragTo(message);
    await expect(
      page.getByRole('list').filter({ has: message }).getByRole('listitem').nth(3),
    ).toContainText('Divider');
    await button('Undo').click();
    await expect(
      page.getByRole('list').filter({ has: message }).getByRole('listitem').nth(2),
    ).toContainText('Divider');
    await button('Redo').click();
    await expect(
      page.getByRole('list').filter({ has: message }).getByRole('listitem').nth(3),
    ).toContainText('Divider');
    await page.getByRole('button', { name: /Text Hello/ }).click();
    await expect(rendered).toContainText('Hello Maya');
    await expect(page.getByText('Custom sample', { exact: true })).toBeVisible();
    await save.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
    await shot('visual');
    await tab('Sample data').click();
    await expect(recipient).toHaveValue('Maya');
    await shot('sample');
    await tab('Preview').click();
    await tab('MJML').click();
    const source = await body.inputValue();
    expect(source.indexOf('<mj-divider')).toBeGreaterThan(source.indexOf('Your project space'));
    expect(
      await body.evaluate((input: HTMLTextAreaElement) => input.value.slice(input.selectionStart)),
    ).toMatch(/^Hello \{\{recipient\.name\}\}/);
    const changed = source.replace('Hello {{recipient.name}}', 'Welcome, {{recipient.name}}!');
    await body.fill(changed);
    await expect(rendered).toContainText('Welcome, Maya!');
    await body.evaluate((el: HTMLTextAreaElement) => {
      el.scrollTop = 240;
    });
    await shot('source');
    await page.getByRole('tab', { name: /AI chat/ }).click();
    await expect(page.getByRole('heading', { name: 'Coming soon' })).toBeVisible();
    await shot('ai');
    await tab('Visual').click();
    await expect(content).toHaveValue('Welcome, {{recipient.name}}!');
    await button('Collapse preview').click();
    await shot('expanded');
    await button('Open preview').click();
    await expect(rendered).toContainText('Welcome, Maya!');
    await save.click();
    await expect(page.getByRole('alert')).toContainText('may be empty');
    await expect(draft).toBeVisible();
    await shot('guidance');
    await tab('MJML').click();
    const guarded = changed.replace(
      '{{recipient.name}}',
      '{{#if rule={"all":[{"field":"recipient.name","operator":"exists"},{"field":"recipient.name","operator":"notEmpty"}]}}}{{recipient.name}}{{else}}friend{{/if}}',
    );
    await body.fill(guarded);
    await expect(rendered).toContainText('Welcome, Maya!');
    const write = page.waitForRequest(
      (request) => request.method() === 'PATCH' && request.url().includes('emailTemplate'),
    );
    await save.click();
    expect((await write).postDataJSON()).toEqual({ mjml: guarded });
    await expect(draft).toHaveCount(0);
    await tab('Sample data').click();
    await button('Reset sample').click();
    await tab('Preview').click();
    await expect(rendered).toContainText('Welcome, Sample Recipient!');
    await tab('Visual').click();
    await shot('saved');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(button('Open preview')).toBeVisible();
    await shot('phone');
    await button('Open preview').click();
    await expect(rendered).toContainText('Welcome, Sample Recipient!');
    await shot('phone-drawer');
    await page.keyboard.press('Escape');
    await expect(button('Open preview')).toBeFocused();
  });
  test('previews unsaved MJML with sample data and persists only an explicit save', async ({
    page,
  }) => {
    const { subject, body, picker, preview, findings, rendered, draft, save, clear } = editor(page);
    await page.getByRole('tab', { name: 'MJML' }).click();
    const changes: Request[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (
        path.startsWith('/api/') &&
        path.includes('emailTemplate') &&
        !path.endsWith('/preview') &&
        !['OPTIONS', 'GET'].includes(request.method())
      )
        changes.push(request);
    });
    await expect(page.getByTitle('Email preview')).toHaveAttribute('sandbox', '');
    await expect(rendered.locator('a[href]')).toHaveCount(0);
    const original = await body.inputValue();
    expect(original).toContain('Hello there');
    await body.focus();
    await body.evaluate((el: HTMLTextAreaElement) => {
      const start = el.value.indexOf('there');
      el.setSelectionRange(start, start);
    });
    for (const _ of 'there') await body.press('Shift+ArrowRight');
    const beforeInsert = await body.evaluate((el) => el.scrollTop);
    await body.press('Tab');
    await expect(picker).toBeFocused();
    await picker.press('Enter');
    await page.getByRole('combobox', { name: 'Search options' }).fill('name');
    await page.getByRole('option', { name: 'Recipient → name' }).click();
    await expect(body).toBeFocused();
    const inserted = original.replace('Hello there', 'Hello {{recipient.name}}');
    await expect(body).toHaveValue(inserted);
    const position = inserted.indexOf('{{recipient.name}}') + '{{recipient.name}}'.length;
    await expect(body).toHaveJSProperty('selectionStart', position);
    await expect(body).toHaveJSProperty('selectionEnd', position);
    await expect(body).toHaveJSProperty('scrollTop', beforeInsert);
    await expect(rendered).toContainText('Hello Sample Recipient');
    await expect(draft).toBeVisible();
    await page.getByRole('button', { name: /^Weekly digest/ }).click();
    await expect(rendered).toContainText('This week');
    await expect(page.getByRole('button', { name: /^Welcome en/ })).toContainText('Draft');
    await page.getByRole('button', { name: /^Welcome en/ }).click();
    await expect(body).toHaveValue(inserted);
    await expect(rendered).toContainText('Hello Sample Recipient');
    await subject.fill('Welcome {{recipient.notAColumn}}');
    await expect(findings).toContainText('recipient.notAColumn');
    await clear.click();
    await expect(body).toHaveValue(original);
    await expect(rendered).toContainText('Hello there');
    await expect(findings).toHaveCount(0);
    const updated = original
      .replace('News from North Studio', 'Your first project')
      .replace('Hello there', 'Hello {{recipient.email}}');
    await subject.fill('Your North Studio guide');
    await body.fill(updated);
    await expect(preview).toContainText('Your North Studio guide');
    await expect(preview).toContainText('Your first project');
    await expect(rendered).toContainText('Hello recipient@example.com');
    expect(changes).toEqual([]);
    await save.click();
    await expect(draft).toHaveCount(0);
    expect(changes).toHaveLength(1);
    expect(changes[0].method()).toBe('PATCH');
    expect(changes[0].postDataJSON()).toEqual({
      subject: 'Your North Studio guide',
      mjml: updated,
    });
    await page.reload();
    await page.getByRole('button', { name: /^Welcome en/ }).click();
    await expect(subject).toHaveValue('Your North Studio guide');
    await expect(rendered).toContainText('Hello recipient@example.com');
  });

  test('a late preview cannot replace another organization’s email at the same slug and locale', async ({
    page,
  }) => {
    const { subject, preview, rendered, findings } = editor(page);
    const held = gate();
    const release = gate();
    const finished = gate();
    await page.route(
      '**/emailTemplates/preview',
      async (route) => {
        const response = await route.fetch();
        held.open();
        await release.opened;
        await route.fulfill({ response });
        finished.open();
      },
      { times: 1 },
    );
    try {
      await subject.fill('North {{recipient.notAColumn}}');
      await held.opened;
      await switchTo(page, 'West Studio');
      await expect(rendered).toContainText('Welcome to West Studio.');
    } finally {
      release.open();
    }
    await finished.opened;
    await expect(preview).toContainText('Welcome to West Studio');
    await expect(preview).toContainText('News from West Studio');
    await expect(rendered).not.toContainText('North Studio');
    await expect(findings).toHaveCount(0);
    await switchTo(page, 'North Studio');
    await page.getByRole('button', { name: /^Welcome en/ }).click();
    await expect(subject).toHaveValue('North {{recipient.notAColumn}}');
    await expect(findings).toContainText('recipient.notAColumn');
  });

  test('a viewer cannot edit the organization template', async ({ page }) => {
    const { subject, body, picker, save, preview } = editor(page);
    const requests: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.endsWith('/emailTemplates/preview') || path.endsWith('/emailTemplate/readLens'))
        requests.push(path);
    });
    await switchTo(page, 'East Studio');
    await expect(page.getByRole('heading', { name: 'Welcome to East Studio' })).toBeVisible();
    for (const control of [body, subject, picker, save, preview])
      await expect(control).toHaveCount(0);
    expect(requests).toEqual([]);
  });
});

for (const name of ['Personal', 'Design team']) {
  test(`${name} renders its own editable template`, async ({ page }) => {
    if (name !== 'Personal') await switchTo(page, name);
    await openTemplates(page);
    const { subject, rendered } = editor(page);
    await expect(subject).toHaveValue(`Welcome to ${name}`);
    await expect(rendered).toContainText(`Welcome to ${name}.`);
  });
}
