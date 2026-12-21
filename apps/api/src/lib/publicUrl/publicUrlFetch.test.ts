import { afterEach, beforeEach, describe, expect, it, type Mock, spyOn } from 'bun:test';
import type dns from 'node:dns/promises';
import { withEnv } from '@template/shared/utils';
import { publicUrlFetch } from '#/lib/publicUrl/publicUrlFetch';
import { resolveEveryHostnameTo } from '#tests/utils/resolveEveryHostnameTo';

let fetchSpy: Mock<typeof fetch>;
let lookupSpy: Mock<typeof dns.lookup>;

const sentRequests = () =>
  fetchSpy.mock.calls.map(([input, init]) => ({
    request: new Request(input as Request, init),
    init,
  }));

const sentRequest = () => sentRequests()[0];

beforeEach(() => {
  fetchSpy = spyOn(globalThis, 'fetch').mockImplementation(
    (async () => new Response('ok')) as unknown as typeof fetch,
  );
  lookupSpy = resolveEveryHostnameTo('93.184.216.34');
});

afterEach(() => {
  fetchSpy.mockRestore();
  lookupSpy.mockRestore();
});

describe('publicUrlFetch', () => {
  it('sends the request to the checked address, keeping the hostname for Host and TLS', async () => {
    resolveEveryHostnameTo('2606:4700::1111', '93.184.216.34');

    await publicUrlFetch('https://proxy.example.com:8443/v1/messages?beta=1', {
      method: 'POST',
      headers: { 'x-api-key': 'key' },
      body: '{}',
    });

    const { request, init } = sentRequest();
    expect(request.url).toBe('https://93.184.216.34:8443/v1/messages?beta=1');
    expect(request.method).toBe('POST');
    expect(request.headers.get('host')).toBe('proxy.example.com:8443');
    expect(request.headers.get('x-api-key')).toBe('key');
    expect(request.redirect).toBe('error');
    expect(await request.text()).toBe('{}');
    expect(init).toMatchObject({ tls: { serverName: 'proxy.example.com' } });
  });

  it('takes what fetch takes: a string, a URL or a Request, with an init over it', async () => {
    const url = 'https://proxy.example.com/v1/models';

    await publicUrlFetch(url);
    await publicUrlFetch(new URL(url));
    await publicUrlFetch(new Request(url, { headers: { 'x-api-key': 'key' } }));
    await publicUrlFetch(new Request(url, { method: 'POST', body: 'first' }), { body: 'second' });

    const requests = sentRequests().map(({ request }) => request);
    expect(requests.map((request) => request.url)).toEqual(
      Array(4).fill('https://93.184.216.34/v1/models'),
    );
    expect(requests.map((request) => request.headers.get('host'))).toEqual(
      Array(4).fill('proxy.example.com'),
    );
    expect(requests[2].headers.get('x-api-key')).toBe('key');
    expect(requests[3].method).toBe('POST');
    expect(await requests[3].text()).toBe('second');
  });

  it('refuses a Request whose body was already read, as fetch does', async () => {
    const url = 'https://proxy.example.com/v1/messages';
    const used = new Request(url, { method: 'POST', body: 'first' });
    await used.text();

    await expect(publicUrlFetch(used)).rejects.toThrow('Request body already used');
    expect(fetchSpy).not.toHaveBeenCalled();

    await publicUrlFetch(used, { body: 'second' });
    expect(await sentRequest().request.text()).toBe('second');
  });

  it('brackets an IPv6 address when the hostname has no IPv4 one', async () => {
    resolveEveryHostnameTo('2606:4700::1111');

    await publicUrlFetch('https://proxy.example.com/health');

    expect(sentRequest().request.url).toBe('https://[2606:4700::1111]/health');
  });

  it('refuses a hostname with any private address, and sends nothing', async () => {
    resolveEveryHostnameTo('93.184.216.34', '10.0.0.5');

    await expect(publicUrlFetch('https://proxy.example.com/')).rejects.toThrow(
      'URL must not resolve to a private or internal address',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses a hostname that does not resolve, or resolves to nothing', async () => {
    lookupSpy.mockImplementation((async () => {
      throw new Error('ENOTFOUND');
    }) as unknown as typeof dns.lookup);
    await expect(publicUrlFetch('https://proxy.example.com/')).rejects.toThrow(
      'URL hostname could not be resolved',
    );

    resolveEveryHostnameTo();
    await expect(publicUrlFetch('https://proxy.example.com/')).rejects.toThrow(
      'URL hostname could not be resolved',
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refuses what the public URL policy refuses before any lookup', async () => {
    for (const input of [
      'https://169.254.169.254/',
      'https://localhost/',
      'http://proxy.example.com/',
      '/v1/messages',
      new URL('https://[::ffff:10.0.0.5]/'),
      new Request('https://proxy.internal/'),
    ])
      await expect(publicUrlFetch(input)).rejects.toMatchObject({ status: 422 });

    expect(lookupSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends a public literal address as written, with no lookup', async () => {
    await publicUrlFetch('https://93.184.216.34/health');

    expect(lookupSpy).not.toHaveBeenCalled();
    expect(sentRequest().request.url).toBe('https://93.184.216.34/health');
    expect(sentRequest().request.redirect).toBe('error');
  });

  it('never follows a redirect: manual stays manual, anything else is an error', async () => {
    const url = 'https://proxy.example.com/';

    await publicUrlFetch(url, { redirect: 'manual' });
    await publicUrlFetch(url, { redirect: 'follow' });
    await publicUrlFetch(new Request(url, { redirect: 'follow' }));
    await publicUrlFetch(url);

    expect(sentRequests().map(({ request }) => request.redirect)).toEqual([
      'manual',
      'error',
      'error',
      'error',
    ]);
  });

  it('opens no connection for a preconnect', () => {
    const preconnectSpy = spyOn(fetch, 'preconnect');

    publicUrlFetch.preconnect('https://10.0.0.5/');

    expect(preconnectSpy).not.toHaveBeenCalled();
    preconnectSpy.mockRestore();
  });

  it('checks nothing in local development', async () => {
    await withEnv({ ENVIRONMENT: 'local' }, () => publicUrlFetch('http://localhost:7500/health'));

    expect(lookupSpy).not.toHaveBeenCalled();
    expect(sentRequest().request.url).toBe('http://localhost:7500/health');
    expect(sentRequest().request.redirect).toBe('error');
  });
});
