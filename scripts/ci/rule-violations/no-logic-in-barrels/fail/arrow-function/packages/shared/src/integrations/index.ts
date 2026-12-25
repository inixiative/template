export const projectIntegrationOwnerViolation = (a: string, b: string): string | null =>
  a === b ? null : 'mismatch';
