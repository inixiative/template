export const pseudoRecord = (fields: Record<string, unknown>) => ({
  ...fields,
  id: '',
});
