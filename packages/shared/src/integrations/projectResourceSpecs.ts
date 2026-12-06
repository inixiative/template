/**
 * @atlas
 * @kind constant
 * @partOf feature:integrations, feature:project
 * @uses none
 */
export type ProjectResourceSpec = {
  kind: string;
  pluralLabel: string;
  defaultProjectName: (resource: {
    name: string;
    metadata?: Record<string, unknown> | null;
  }) => string;
};

/**
 * App-level registry mapping Integration providers to the IntegrationResource
 * kinds that can be turned into or linked as Projects (R-2026-11-24-04).
 */
export const PROJECT_RESOURCE_SPECS: Readonly<Record<string, readonly ProjectResourceSpec[]>> = {
  // TEMPLATE ABOVE
};

export const projectResourceSpecsFor = (
  provider: string | null | undefined,
): readonly ProjectResourceSpec[] => (provider ? (PROJECT_RESOURCE_SPECS[provider] ?? []) : []);
