/**
 * @atlas
 * @kind constructor
 * @partOf infrastructure:prisma
 * @uses none
 */
export class RuleValidationError extends Error {
  constructor(public readonly errors: string[]) {
    super(errors.join('; '));
    this.name = 'RuleValidationError';
  }
}
