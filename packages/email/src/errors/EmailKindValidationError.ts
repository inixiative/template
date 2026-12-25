/**
 * @atlas
 * @kind constructor
 * @partOf feature:email
 * @uses none
 */
export class EmailKindValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailKindValidationError';
  }
}
