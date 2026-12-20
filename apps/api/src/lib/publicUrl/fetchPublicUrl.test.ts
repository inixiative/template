import { afterEach, beforeEach, describe, expect, it, type Mock, spyOn } from 'bun:test';
import dns from 'node:dns/promises';
import { withEnv } from '@template/shared/utils';
import { fetchPublicUrl } from '#/lib/publicUrl/fetchPublicUrl';

type Address = { address: string; family: 4 | 6 };

const proxy = { label: 'Proxy URL' };

let fetchSpy: Mock<typeof fetch>;
let lookupSpy: Mock<typeof dns.lookup>;

const resolveTo = (...addresses: Address[]) =>
  lookupSpy.mockImplementation((async () => addresses) as unknown as typeof dns.lookup);

const sentRequest = () => {
  const [url, init] = fetchSpy.mock.calls[0] ?? [];
  return { url, init, headers: new Headers(init?.headers) };
};

beforeEach(() => {
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    (async () => new Response('ok')) as unknown as typeof fetch,
  );
  lookupSpy = spyOn(dns, 'lookup');
});

afterEach(() => {
  fetchSpy.mockRestore();
  lookupSpy.mockRestore();
});

describe('fetchPublicUrl', () => {
  it('sends the request to the checked address, keeping the hostname for Host and TLS', async () => {
    resolveTo({ address: '2606:4700::1111', family: 6 }, { address: '93.184.216.34', family: 4 });

    await fetchPublicUrl(
      'https://proxy.example.com:8443/v1/messages?beta=1',
      { method: 'POST', headers: { 'x-api-key': 'key' }, body: '{}' },
      proxy,
    );

    const { url, init, headers } = sentRequest();
    expect(url).toBe('https://93.184.216.34:8443/v1/messages?beta=1');
    expect(headers.get('host')).toBe('proxy.example.com:8443');
    expect(headers.get('x-api-key')).toBe('key');
    expect(init).toMatchObject({
      method: 'POST',
      body: '{}',
      redirect: 'error',
      tls: { serverName: 'proxy.example.com' },
    });
  });

  it('brackets an IPv6 address when the hostname has no IPv4 one', async () => {
    resolveTo({ address: '2606:4700::1111', family: 6 });

    await fetchPublicUrl('https://proxy.example.com/health', {}, proxy);

    expect(sentRequest().url).toBe('https://[2606:4700::1111]/health');
  });

  it('refuses a hostname with any private address, and sends nothing', async () => {
    resolveTo({ address: '93.184.216.34', family: 4 }, { address: '10.0.0.5', family: 4 });

    await expect(fetchPublicUrl('https://proxy.example.com/', {}, proxy)).rejects.toThrow(
      'Proxy URL must not resolve to a private or internal address',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses a hostname that does not resolve, or resolves to nothing', async () => {
    lookupSpy.mockImplementation((async () => {
      throw new Error('ENOTFOUND');
    }) as unknown as typeof dns.lookup);
    await expect(fetchPublicUrl('https://proxy.example.com/', {}, proxy)).rejects.toThrow(
      'Proxy URL hostname could not be resolved',
    );

    resolveTo();
    await expect(fetchPublicUrl('https://proxy.example.com/', {}, proxy)).rejects.toThrow(
      'Proxy URL must not resolve to a private or internal address',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses what the URL policy refuses before any lookup', async () => {
    for (const url of [
      'https://169.254.169.254/',
      'https://localhost/',
      'http://proxy.example.com/',
    ])
      await expect(fetchPublicUrl(url, {}, proxy)).rejects.toMatchObject({ status: 400 });

    expect(lookupSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends a public literal address as written, with no lookup', async () => {
    await fetchPublicUrl('https://93.184.216.34/health', {}, proxy);

    expect(lookupSpy).not.toHaveBeenCalled();
    expect(sentRequest().url).toBe('https://93.184.216.34/health');
  });

  it('never follows a redirect: manual stays manual, anything else is an error', async () => {
    resolveTo({ address: '93.184.216.34', family: 4 });

    await fetchPublicUrl('https://proxy.example.com/', { redirect: 'manual' }, proxy);
    await fetchPublicUrl('https://proxy.example.com/', { redirect: 'follow' }, proxy);

    expect(fetchSpy.mock.calls.map(([, init]) => init?.redirect)).toEqual(['manual', 'error']);
  });

  it('checks nothing in local development', async () => {
    await withEnv({ ENVIRONMENT: 'local' }, () =>
      fetchPublicUrl('http://localhost:7500/health', {}, proxy),
    );

    expect(lookupSpy).not.toHaveBeenCalled();
    expect(sentRequest().url).toBe('http://localhost:7500/health');
    expect(sentRequest().init?.redirect).toBe('error');
  });
});
