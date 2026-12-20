/**
 * @atlas
 * @kind validator
 * @partOf feature:webhooks, feature:integrations
 * @uses primitive:errors
 */
import { makeError } from '#/lib/errors';
import { hostnameOf } from '#/lib/publicUrl/hostnameOf';
import { isPrivateAddress } from '#/lib/publicUrl/isPrivateAddress';
import { isPublicUrlPolicyEnforced } from '#/lib/publicUrl/isPublicUrlPolicyEnforced';

export type PublicUrlOptions = { label: string };

export const validatePublicUrl = (url: string, { label }: PublicUrlOptions): void => {
  if (!URL.canParse(url)) throw makeError({ status: 400, message: `${label} must be a valid URL` });
  const parsed = new URL(url);

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    throw makeError({ status: 400, message: `${label} must use http or https` });

  if (!isPublicUrlPolicyEnforced()) return;

  if (parsed.protocol !== 'https:')
    throw makeError({ status: 400, message: `${label} must use https` });

  const hostname = hostnameOf(parsed);
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.local') ||
    isPrivateAddress(hostname)
  )
    throw makeError({
      status: 400,
      message: `${label} must not target a private or internal address`,
    });
};
