/**
 * @atlas
 * @kind constructor
 * @partOf feature:email
 * @uses none
 */
export type MjmlIssue = {
  line: number;
  message: string;
  tagName: string;
};

export class MjmlValidationError extends Error {
  readonly issues: MjmlIssue[];

  constructor(issues: MjmlIssue[]) {
    super(
      `Invalid MJML:\n${issues.map(({ line, tagName, message }) => `  line ${line}, ${tagName}: ${message}`).join('\n')}`,
    );
    this.name = 'MjmlValidationError';
    this.issues = issues;
  }
}
