/**
 * @atlas
 * @kind component, componentSection
 * @partOf feature:email
 * @uses primitive:ui
 */
export type EmailComponentRefsProps = {
  componentSlugs: readonly string[];
  missingComponentSlugs: readonly string[];
  expectations?: readonly string[];
};

export const EmailComponentRefs = ({
  componentSlugs,
  missingComponentSlugs,
  expectations = [],
}: EmailComponentRefsProps) => {
  if (
    componentSlugs.length === 0 &&
    missingComponentSlugs.length === 0 &&
    expectations.length === 0
  ) {
    return null;
  }
  return (
    <div className="space-y-1.5 border-t pt-4 text-sm text-muted-foreground">
      {componentSlugs.length > 0 && <p>Components: {componentSlugs.join(', ')}</p>}
      {missingComponentSlugs.length > 0 && (
        <p className="text-destructive">Missing components: {missingComponentSlugs.join(', ')}</p>
      )}
      {expectations.length > 0 && <p>Expected variables: {expectations.join(', ')}</p>}
    </div>
  );
};
