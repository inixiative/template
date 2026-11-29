export const railwayCliOptions = (projectId: string) => ({
  encoding: 'utf-8' as const,
  cwd: process.cwd(),
  env: { ...process.env, RAILWAY_PROJECT_ID: projectId },
});
