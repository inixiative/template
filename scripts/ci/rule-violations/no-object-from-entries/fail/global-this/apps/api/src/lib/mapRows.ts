export const globalCall = (entries: [string, string][]): Record<string, string> =>
  globalThis.Object.fromEntries(entries);
