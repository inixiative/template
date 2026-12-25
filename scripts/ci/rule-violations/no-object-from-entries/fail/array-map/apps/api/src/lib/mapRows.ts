export const mapRows = (rows: { id: string; name: string }[]): Record<string, string> =>
  Object.fromEntries(rows.map((row) => [row.id, row.name]));
