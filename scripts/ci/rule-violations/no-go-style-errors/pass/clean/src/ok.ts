export const assertPositive = (value: number): number => {
  if (value <= 0) throw new Error('must be positive');
  return value;
};
