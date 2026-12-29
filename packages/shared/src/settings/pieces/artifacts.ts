/**
 * @atlas
 * @kind constant
 * @partOf primitive:shared, feature:files
 * @uses none
 */
export const preserveOnRevoke = {
  valueType: 'text',
  defaultValue: 'preserve',
  options: [
    { value: 'preserve', label: 'Preserve copy' },
    { value: 'none', label: 'Remove binding' },
  ],
  label: 'Preserve bound files on revoke',
  description:
    'Whether to keep a frozen copy in your root or remove the binding when access to a bound artifact is lost.',
} as const;
