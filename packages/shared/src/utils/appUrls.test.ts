import { describe, expect, it } from 'bun:test';
import { appUrls } from '@template/shared/utils/appUrls';
import { installEnvOverrideProxy, withEnv } from '@template/shared/utils/envOverrides';

installEnvOverrideProxy();

describe('appUrls', () => {
  it('builds URLs with paths and query parameters for each app surface', async () => {
    await withEnv(
      {
        API_URL: 'https://api.example.test/',
        WEB_URL: 'https://web.example.test',
        ADMIN_URL: 'https://admin.example.test',
        SUPERADMIN_URL: 'https://superadmin.example.test',
      },
      () => {
        expect(appUrls.api()).toBe('https://api.example.test/');
        expect(appUrls.api('/unsubscribe', { token: 'abc=123' })).toBe(
          'https://api.example.test/unsubscribe?token=abc%3D123',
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

  it('reads VITE_* origins when server env vars are unset', async () => {
    await withEnv(
      {
        API_URL: undefined,
        WEB_URL: undefined,
        ADMIN_URL: undefined,
        SUPERADMIN_URL: undefined,
        VITE_API_URL: 'https://vite-api.example.test',
        VITE_WEB_URL: 'https://vite-web.example.test',
        VITE_ADMIN_URL: undefined,
        VITE_SUPERADMIN_URL: 'https://vite-superadmin.example.test',
      },
      () => {
        expect(appUrls.origins.api).toBe('https://vite-api.example.test');
        expect(appUrls.origins.web).toBe('https://vite-web.example.test');
        expect(appUrls.origins.admin).toBeUndefined();
        expect(appUrls.origins.superadmin).toBe('https://vite-superadmin.example.test');
        expect(appUrls.frontendOrigins()).toEqual([
          'https://vite-web.example.test',
          'https://vite-superadmin.example.test',
        ]);
      },
    );
  });

  it('throws when the target app origin is missing or the path escapes the app', async () => {
    await withEnv(
      {
        WEB_URL: undefined,
        VITE_WEB_URL: undefined,
        API_URL: 'https://api.example.test',
      },
      () => {
        expect(() => appUrls.web('/login')).toThrow('Web URL is not configured');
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
