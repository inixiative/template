/**
 * @atlas
 * @kind config
 * @partOf feature:email
 * @uses none
 */
import { isLocalDatabaseUrl } from '../../scripts/db/requireLocalDatabase';

export const testEnvironment = () => {
  const { DATABASE_URL, E2E_DATABASE, WEB_URL, API_URL, IS_E2E, NODE_ENV } = process.env;
  if (
    !WEB_URL ||
    !API_URL ||
    !DATABASE_URL ||
    !E2E_DATABASE ||
    IS_E2E !== '1' ||
    NODE_ENV !== 'test' ||
    !isLocalDatabaseUrl(DATABASE_URL) ||
    new URL(DATABASE_URL).pathname !== `/${E2E_DATABASE}`
  ) {
    throw new Error(
      'Use bash tests/e2e/run.sh in a prepared worktree with its local test database.',
    );
  }
  return { WEB_URL, API_URL };
};
