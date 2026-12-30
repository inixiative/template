/**
 * @atlas
 * @kind utils
 * @partOf infrastructure:observability
 * @uses primitive:shared
 */
export const apiVersion = (): string =>
  process.env.API_VERSION ||
  process.env.RAILWAY_GIT_COMMIT_SHA ||
  process.env.OTEL_SERVICE_VERSION ||
  'development';
