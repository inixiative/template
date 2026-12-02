/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const presenceRule = (path: string) => ({
  all: [
    { field: path, operator: 'exists' },
    { field: path, operator: 'notEmpty' },
  ],
});
