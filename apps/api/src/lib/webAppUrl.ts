/**
 * @atlas
 * @kind utils
 * @partOf feature:auth
 * @uses none
 */
export const webAppUrl = (path: string, params: Record<string, string> = {}) => {
  const url = new URL(path, process.env.WEB_URL);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
};
