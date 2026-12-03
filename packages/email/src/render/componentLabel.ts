/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const componentLabel = (slug: string): string => {
  const words = slug.replaceAll('-', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};
