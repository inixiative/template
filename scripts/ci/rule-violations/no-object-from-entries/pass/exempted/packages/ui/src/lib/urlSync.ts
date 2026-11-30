export const toRecord = (params: URLSearchParams): Record<string, string> =>
  Object.fromEntries(params);
