/**
 * @atlas
 * @kind utils
 * @partOf feature:webhooks
 * @uses primitive:errors
 */
import dns from 'node:dns/promises';
import { isIP } from 'node:net';
import { sortBy } from 'lodash-es';
import { makeError } from '#/lib/errors';
import { hostnameOf } from '#/lib/webhooks/validators/hostnameOf';
import { isEnforcedEnvironment } from '#/lib/webhooks/validators/isEnforcedEnvironment';
import { isPrivateAddress } from '#/lib/webhooks/validators/isPrivateAddress';
import {
  type ValidateOptions,
  validateWebhookUrl,
} from '#/lib/webhooks/validators/validateWebhookUrl';

export const fetchPublicUrl = async (
  url: string,
  init: RequestInit = {},
  { enforce = isEnforcedEnvironment(), label = 'URL' }: ValidateOptions = {},
): Promise<Response> => {
  validateWebhookUrl(url, { enforce, label });
  const request = { ...init, redirect: init.redirect === 'manual' ? 'manual' : 'error' } as const;
  if (!enforce) return fetch(url, request);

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
