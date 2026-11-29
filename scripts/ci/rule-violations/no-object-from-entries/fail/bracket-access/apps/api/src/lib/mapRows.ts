export const mapRows = (entries: [string, string][]): Record<string, string> =>
  Object['fromEntries'](entries);
