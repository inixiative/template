export const destructured = (entries: [string, string][]): Record<string, string> => {
  const { fromEntries } = Object;
  return fromEntries(entries);
};
