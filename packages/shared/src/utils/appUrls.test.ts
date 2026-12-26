import { describe, expect, it } from 'bun:test';
import { appUrls } from '@template/shared/utils/appUrls';
import { installEnvOverrideProxy, withEnv } from '@template/shared/utils/envOverrides';

installEnvOverrideProxy();

describe('appUrls', () => {
  it('builds URLs with paths, query parameters, and preserved base paths for each app surface', async () => {
    await withEnv(
      {
        API_URL: 'https://api.example.test/base/',
        WEB_URL: 'https://web.example.test',
        ADMIN_URL: 'https://admin.example.test',
        SUPERADMIN_URL: 'https://superadmin.example.test',
      },
      () => {
        expect(appUrls.api()).toBe('https://api.example.test/base/');
        expect(appUrls.api('/unsubscribe', { token: 'abc=123' })).toBe(
          'https://api.example.test/base/unsubscribe?token=abc%3D123',
        );
        expect(appUrls.web('/resetPassword')).toBe('https://web.example.test/resetPassword');
        expect(appUrls.admin('/login', { next: '/users' })).toBe(
          'https://admin.example.test/login?next=%2Fusers',
        );
        expect(appUrls.superadmin('/communications/emailLog')).toBe(
          'https://superadmin.example.test/communications/emailLog',
        );
      },
    );
  });

  it('normalizes frontendOrigins and never falls back to VITE_* on the server', async () => {
    await withEnv(
      {
        WEB_URL: undefined,
        ADMIN_URL: 'https://admin.example.test/dashboard/',
        SUPERADMIN_URL: 'file:///admin',
        VITE_WEB_URL: 'https://vite-web.example.test',
        VITE_ADMIN_URL: 'https://vite-admin.example.test',
      },
      () => {
        expect(appUrls.baseUrls.web).toBeUndefined();
        expect(appUrls.frontendBaseUrls()).toEqual([
          'https://admin.example.test/dashboard/',
          'file:///admin',
        ]);
        expect(appUrls.frontendOrigins()).toEqual(['https://admin.example.test']);
        expect(appUrls.primaryFrontend('/resetPassword')).toBe(
          'https://admin.example.test/dashboard/resetPassword',
        );
      },
    );
  });

  it('throws when the target app base URL is missing or the path escapes the app', async () => {
    await withEnv(
      {
        WEB_URL: undefined,
        ADMIN_URL: undefined,
        SUPERADMIN_URL: undefined,
        API_URL: 'https://api.example.test',
      },
      () => {
        expect(() => appUrls.web('/login')).toThrow('Web URL is not configured');
        expect(() => appUrls.primaryFrontend('/login')).toThrow('Frontend URL is not configured');
        expect(() => appUrls.api('https://evil.example.test/steal')).toThrow(
          'Expected an app path starting with /',
        );
        expect(() => appUrls.api('//evil.example.test/steal')).toThrow(
          'Expected an app path starting with /',
        );
      },
    );
  });
});
