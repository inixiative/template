/**
 * @atlas
 * @kind utils
 * @partOf feature:segment
 * @uses primitive:jobs
 */
import { chunk, uniqBy } from 'es-toolkit';
import { enqueueJob } from '#/jobs/enqueue';
import type { CustomerParty } from '#/modules/customerRelationship/lib/customerRelationshipParties';

const CUSTOMERS_PER_JOB = 2000;

export const enqueueSegmentReconcileForCustomers = async (
  customers: (CustomerParty | null)[],
): Promise<void> => {
  const present = uniqBy(
    customers.filter((customer): customer is CustomerParty => customer !== null),
    ({ customerModel, customerId }) => `${customerModel}:${customerId}`,
  );
  for (const customers of chunk(present, CUSTOMERS_PER_JOB))
    await enqueueJob('reconcileCustomerRelationshipSegments', { customers });
};
