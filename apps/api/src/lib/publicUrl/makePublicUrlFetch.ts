/**
 * @atlas
 * @kind utils
 * @partOf feature:webhooks, feature:integrations
 * @uses primitive:errors
 */
import dns from 'node:dns/promises';
import { isIP } from 'node:net';
import { sortBy } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { hostnameOf } from '#/lib/publicUrl/hostnameOf';
import { isPrivateAddress } from '#/lib/publicUrl/isPrivateAddress';
import { isPublicUrlPolicyEnforced } from '#/lib/publicUrl/isPublicUrlPolicyEnforced';
import { type PublicUrlOptions, validatePublicUrl } from '#/lib/publicUrl/validatePublicUrl';

export const makePublicUrlFetch = ({ label }: PublicUrlOptions): typeof fetch => {
  const publicUrlFetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input);
    validatePublicUrl(url, { label });
    // why: Bun copies a used Request with an empty body, where fetch refuses to send it.
    if (input instanceof Request && input.bodyUsed && init?.body == null)
      throw new TypeError('Request body already used');
    const request = input instanceof Request ? new Request(input, init) : new Request(url, init);
    const redirect = request.redirect === 'manual' ? 'manual' : 'error';
    const target = new URL(request.url);
    const hostname = hostnameOf(target);
    if (!isPublicUrlPolicyEnforced() || isIP(hostname)) return fetch(request, { redirect });

    const addresses = await dns.lookup(hostname, { all: true }).catch(() => []);
    if (!addresses.length)
      throw makeError({ status: 400, message: `${label} hostname could not be resolved` });
    if (addresses.some(({ address }) => isPrivateAddress(address)))
      throw makeError({
        status: 400,
        message: `${label} must not resolve to a private or internal address`,
      });

    // why: the request goes to the address that was checked, so a later DNS answer cannot move it.
    const [{ address, family }] = sortBy(addresses, 'family');
    const headers = new Headers(request.headers);
    headers.set('host', target.host);
    target.hostname = family === 6 ? `[${address}]` : address;
    return fetch(new Request(target.href, request), {
      headers,
      redirect,
      tls: { serverName: hostname },
    });
  };

  // why: a preconnect would open a connection to an address nobody checked.
  return Object.assign(publicUrlFetch, { preconnect: () => {} });
};
