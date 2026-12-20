/**
 * @atlas
 * @kind script
 * @partOf infrastructure:scripts
 * @uses none
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'host.docker.internal']);

/** Whether Postgres clients connect to this machine for `url`. They let a `host` parameter win over the URL's own. */
export const isLocalDatabaseUrl = (url: string | undefined): boolean => {
  if (!url || !URL.canParse(url)) return false;
  const { hostname, searchParams } = new URL(url);
  return LOCAL_HOSTS.has(hostname) && !searchParams.has('host') && !searchParams.has('hostaddr');
};

// Run by the scripts that destroy data, before they do anything.
if (import.meta.main && !isLocalDatabaseUrl(process.env.DATABASE_URL)) {
  console.error('Refused: DATABASE_URL is not a database on this machine.');
  process.exit(3);
}
