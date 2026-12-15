export const assertPositive = (value: number): number => {
  if (value <= 0) throw new Error('must be positive');
  return value;
};

export const validateInput = (value: string): { ok: true } | { ok: false; error: string } =>
  value ? { ok: true } : { ok: false, error: 'empty' };
