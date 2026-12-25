import { describe, expect, it } from 'bun:test';
import { withEnv } from '@template/shared/utils';
import { validatePublicUrl } from '#/lib/publicUrl/validatePublicUrl';

const webhook = { label: 'Webhook URL' };

describe('validatePublicUrl', () => {
  describe('enforced', () => {
    it('allows public https URLs', () => {
      expect(() => validatePublicUrl('https://example.com/hooks', webhook)).not.toThrow();
      expect(() =>
        validatePublicUrl('https://hooks.example.com:8443/path?x=1', webhook),
      ).not.toThrow();
    });

    it('rejects malformed URLs', () => {
      expect(() => validatePublicUrl('not a url', webhook)).toThrow('must be a valid URL');
    });

    it('rejects non-http(s) schemes', () => {
      expect(() => validatePublicUrl('ftp://example.com', webhook)).toThrow(
        'must use http or https',
      );
      expect(() => validatePublicUrl('file:///etc/passwd', webhook)).toThrow(
        'must use http or https',
      );
    });

    it('rejects plain http', () => {
      expect(() => validatePublicUrl('http://example.com/hooks', webhook)).toThrow(
        'must use https',
      );
    });

    it('rejects localhost hostnames', () => {
      expect(() => validatePublicUrl('https://localhost/hooks', webhook)).toThrow(
        'private or internal',
      );
      expect(() => validatePublicUrl('https://api.localhost/hooks', webhook)).toThrow(
        'private or internal',
      );
    });

    it('rejects private-network DNS suffixes', () => {
      for (const url of ['https://api.railway.internal/hooks', 'https://printer.local/hooks'])
        expect(() => validatePublicUrl(url, webhook)).toThrow('private or internal');
    });

    it('rejects private literal addresses', () => {
      for (const host of [
        '127.0.0.1',
        '10.1.2.3',
        '172.16.0.1',
        '192.168.1.1',
        '169.254.169.254',
        '100.64.0.1',
        '0.0.0.0',
        '[::1]',
        '[fd00::1]',
        '[fe80::1]',
        '[::ffff:10.0.0.1]',
      ]) {
        expect(() => validatePublicUrl(`https://${host}/hooks`, webhook)).toThrow(
          'private or internal',
        );
      }
    });

    it('allows public literal addresses', () => {
      expect(() => validatePublicUrl('https://93.184.216.34/hooks', webhook)).not.toThrow();
      expect(() => validatePublicUrl('https://[2606:2800:220:1::1]/hooks', webhook)).not.toThrow();
    });
  });

  describe('not enforced (local)', () => {
    const locally = <T>(run: () => T) => withEnv({ ENVIRONMENT: 'local' }, run);

    it('allows http and private hosts', async () => {
      await locally(() => {
        expect(() => validatePublicUrl('http://localhost:3000/hooks', webhook)).not.toThrow();
        expect(() => validatePublicUrl('http://10.0.0.1/hooks', webhook)).not.toThrow();
      });
    });

    it('still rejects malformed URLs and non-http schemes', async () => {
      await locally(() => {
        expect(() => validatePublicUrl('not a url', webhook)).toThrow('must be a valid URL');
        expect(() => validatePublicUrl('file:///etc/passwd', webhook)).toThrow(
          'must use http or https',
        );
      });
    });
  });
});
