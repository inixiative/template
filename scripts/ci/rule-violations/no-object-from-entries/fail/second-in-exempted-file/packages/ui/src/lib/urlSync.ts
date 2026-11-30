export const toRecord = (params: URLSearchParams): Record<string, string> =>
  Object.fromEntries(params);

export const extraViolation = (pairs: [string, string][]): Record<string, string> =>
  Object.fromEntries(pairs);
