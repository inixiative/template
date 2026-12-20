/**
 * @atlas
 * @kind utils
 * @partOf feature:webhooks
 */
export const hostnameOf = (parsed: URL): string =>
  parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '');
