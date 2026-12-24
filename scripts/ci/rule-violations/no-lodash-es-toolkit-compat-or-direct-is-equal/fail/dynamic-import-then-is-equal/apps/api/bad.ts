export const bad = (a: unknown, b: unknown) =>
  import('es-toolkit').then(({ isEqual }) => isEqual(a, b));
