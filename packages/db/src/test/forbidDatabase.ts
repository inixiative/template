/**
 * @atlas
 * @kind test
 * @partOf primitive:testFactories
 * @uses infrastructure:prisma
 */
import { afterEach, beforeEach, spyOn } from 'bun:test';
import { PrismaPg } from '@prisma/adapter-pg';

const blockConnection = () =>
  spyOn(PrismaPg.prototype, 'connect').mockImplementation(async () => {
    throw new Error('Database access forbidden in memory-only tests');
  });

let connection: ReturnType<typeof blockConnection>;

beforeEach(() => {
  connection = blockConnection();
});

afterEach(() => {
  const attempts = connection.mock.calls.length;
  connection.mockRestore();
  if (attempts) throw new Error(`Unexpected database access (connection attempts: ${attempts})`);
});
