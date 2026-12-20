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

export const fetchPublicUrl = async (
  url: string,
  init: RequestInit,
  { label }: PublicUrlOptions,
): Promise<Response> => {
  validatePublicUrl(url, { label });
  const request = { ...init, redirect: init.redirect === 'manual' ? 'manual' : 'error' } as const;
  if (!isPublicUrlPolicyEnforced()) return fetch(url, request);

  const target = new URL(url);
  const hostname = hostnameOf(target);
  if (isIP(hostname)) return fetch(url, request);

  const addresses = await dns.lookup(hostname, { all: true }).catch(() => {
    throw makeError({ status: 400, message: `${label} hostname could not be resolved` });
  });
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address)))
    throw makeError({
      status: 400,
      message: `${label} must not resolve to a private or internal address`,
    });

  // why: the request goes to the address that was checked, so a later DNS answer cannot move it.
  const [{ address, family }] = sortBy(addresses, 'family');
  const headers = new Headers(init.headers);
  headers.set('host', target.host);
  target.hostname = family === 6 ? `[${address}]` : address;
  return fetch(target.href, { ...request, headers, tls: { serverName: hostname } });
};
