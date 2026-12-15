/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
export const defaultMjmlSkeleton = (
  content = '<mj-text>Start writing your email…</mj-text>',
) => `<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        ${content}
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`;
