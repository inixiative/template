export const bad = async (a: unknown, b: unknown) => (await import('es-toolkit')).isEqual(a, b);
