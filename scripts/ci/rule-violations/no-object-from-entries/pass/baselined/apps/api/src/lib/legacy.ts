export const legacyMap = (ids: string[]): Record<string, true> =>
  Object.fromEntries(ids.map((id) => [id, true]));
