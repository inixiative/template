/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { test as base, expect, type Locator } from '@playwright/test';

type OpenStory = (id: string, target: Locator, theme?: 'light' | 'dark') => Promise<void>;

export const test = base.extend<{ openStory: OpenStory }>({
  openStory: async ({ page, request, baseURL }, use) => {
    const errors: string[] = [];
    const record = (error: Error) => errors.push(error.message);
    page.on('pageerror', record);
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === baseURL && !url.pathname.startsWith('/api/')) return route.continue();
      errors.push(`Unexpected story request to ${url.origin}${url.pathname}`);
      return route.abort();
    });
    try {
      const response = await request.get('/meta.json');
      expect(response.ok()).toBe(true);
      const { stories }: { stories: Record<string, unknown> } = await response.json();
      await use(async (id, target, theme = 'light') => {
        expect(Object.hasOwn(stories, id), id).toBe(true);
        const search = new URLSearchParams({ story: id, mode: 'preview', theme });
        await page.goto(`/?${search}`);
        await expect(page.locator('html[data-storyloaded]')).toBeAttached();
        await expect(target).toBeVisible();
      });
    } finally {
      page.off('pageerror', record);
      expect.soft(errors, 'Story errors').toEqual([]);
    }
  },
});
