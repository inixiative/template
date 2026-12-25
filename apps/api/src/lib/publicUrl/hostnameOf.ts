/**
 * @atlas
 * @kind utils
 * @partOf feature:webhooks, feature:integrations
 */
export const hostnameOf = (parsed: URL): string =>
  parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '');
