/**
 * @atlas
 * @kind constant
 * @partOf infrastructure:billing
 * @uses none
 */
import { defineApiOperations, makeApiOperation } from '@inixiative/api-client/operation';
import { z } from 'zod';

// why: Polar's own maximum page size; an account holds a handful of either
const MAXIMUM_PAGE_SIZE = 100;

const billingAccountInputSchema = z.object({ billingAccountId: z.string() });
const externalCustomerInputSchema = z.object({ externalCustomerId: z.string() });

const customerBodySchema = z.object({ id: z.string() });
const itemsBodySchema = <Item extends z.ZodType>(item: Item) => z.object({ items: z.array(item) });

const subscriptionBodySchema = z.object({
  id: z.string(),
  status: z.string(),
  current_period_start: z.string().nullish(),
  current_period_end: z.string().nullish(),
  cancel_at_period_end: z.boolean(),
  ended_at: z.string().nullish(),
});

const paymentMethodBodySchema = z.object({
  type: z.string(),
  is_default: z.boolean(),
  method_metadata: z
    .object({
      brand: z.string().nullish(),
      last4: z.string().nullish(),
      exp_month: z.number().nullish(),
      exp_year: z.number().nullish(),
    })
    .nullish(),
});

export type PolarSubscription = z.infer<typeof subscriptionBodySchema>;
export type PolarPaymentMethod = z.infer<typeof paymentMethodBodySchema>;

const readError = (body: unknown) => {
  const { detail } = z.object({ detail: z.unknown() }).parse(body);
  return { detail: typeof detail === 'string' ? detail : JSON.stringify(detail) };
};

/** Every Polar request billing makes. */
export const polarOperations = defineApiOperations({
  'customers.read': makeApiOperation({
    key: 'customers.read',
    idempotent: true,
    response: 'json',
    input: billingAccountInputSchema,
    readableStatuses: [404],
    readError,
    toRequest: ({ billingAccountId }) => ({
      path: `/v1/customers/external/${encodeURIComponent(billingAccountId)}`,
    }),
    parse: ({ status, body }) => (status === 404 ? null : customerBodySchema.parse(body).id),
  }),
  'customers.create': makeApiOperation({
    key: 'customers.create',
    idempotent: false,
    response: 'json',
    input: z.object({
      external_id: z.string(),
      name: z.string(),
      type: z.literal('team'),
      owner: z.object({ email: z.string(), name: z.string(), external_id: z.string() }),
    }),
    readError,
    toRequest: (body) => ({ method: 'POST', path: '/v1/customers/', body }),
    parse: ({ body }) => customerBodySchema.parse(body).id,
  }),
  'customers.update': makeApiOperation({
    key: 'customers.update',
    idempotent: true,
    response: 'json',
    input: externalCustomerInputSchema.extend({ name: z.string() }),
    readError,
    toRequest: ({ externalCustomerId, ...body }) => ({
      method: 'PATCH',
      path: `/v1/customers/${encodeURIComponent(externalCustomerId)}`,
      body,
    }),
    parse: () => undefined,
  }),
  'customers.delete': makeApiOperation({
    key: 'customers.delete',
    idempotent: true,
    response: 'empty',
    input: billingAccountInputSchema,
    readableStatuses: [404],
    readError,
    toRequest: ({ billingAccountId }) => ({
      method: 'DELETE',
      path: `/v1/customers/external/${encodeURIComponent(billingAccountId)}`,
    }),
    parse: () => undefined,
  }),
  'members.list': makeApiOperation({
    key: 'members.list',
    idempotent: true,
    response: 'json',
    input: externalCustomerInputSchema,
    readError,
    toRequest: ({ externalCustomerId }) => ({
      path: '/v1/members/',
      query: { customer_id: externalCustomerId },
    }),
    parse: ({ body }) =>
      itemsBodySchema(z.object({ id: z.string(), role: z.string() })).parse(body).items,
  }),
  'members.update': makeApiOperation({
    key: 'members.update',
    idempotent: true,
    response: 'json',
    input: z.object({
      memberId: z.string(),
      email: z.string().optional(),
      name: z.string().optional(),
    }),
    readError,
    toRequest: ({ memberId, ...body }) => ({
      method: 'PATCH',
      path: `/v1/members/${encodeURIComponent(memberId)}`,
      body,
    }),
    parse: () => undefined,
  }),
  'paymentMethods.list': makeApiOperation({
    key: 'paymentMethods.list',
    idempotent: true,
    response: 'json',
    input: externalCustomerInputSchema,
    readError,
    toRequest: ({ externalCustomerId }) => ({
      path: `/v1/customers/${encodeURIComponent(externalCustomerId)}/payment-methods`,
      query: { limit: MAXIMUM_PAGE_SIZE },
    }),
    parse: ({ body }) => itemsBodySchema(paymentMethodBodySchema).parse(body).items,
  }),
  'subscriptions.list': makeApiOperation({
    key: 'subscriptions.list',
    idempotent: true,
    response: 'json',
    input: externalCustomerInputSchema,
    readError,
    toRequest: ({ externalCustomerId }) => ({
      path: '/v1/subscriptions/',
      query: { customer_id: externalCustomerId, limit: MAXIMUM_PAGE_SIZE },
    }),
    parse: ({ body }) => itemsBodySchema(subscriptionBodySchema).parse(body).items,
  }),
  'subscriptions.revoke': makeApiOperation({
    key: 'subscriptions.revoke',
    idempotent: true,
    response: 'json',
    input: z.object({ subscriptionId: z.string() }),
    readError,
    toRequest: ({ subscriptionId }) => ({
      method: 'DELETE',
      path: `/v1/subscriptions/${encodeURIComponent(subscriptionId)}`,
    }),
    parse: () => undefined,
  }),
  'checkouts.create': makeApiOperation({
    key: 'checkouts.create',
    idempotent: false,
    response: 'json',
    input: z.object({
      products: z.array(z.string()),
      external_customer_id: z.string(),
      success_url: z.string(),
      return_url: z.string(),
    }),
    readError,
    toRequest: (body) => ({ method: 'POST', path: '/v1/checkouts/', body }),
    parse: ({ body }) => z.object({ url: z.string() }).parse(body),
  }),
  'customerSessions.create': makeApiOperation({
    key: 'customerSessions.create',
    idempotent: false,
    response: 'json',
    input: z.object({
      external_customer_id: z.string(),
      external_member_id: z.string(),
      return_url: z.string(),
    }),
    readError,
    toRequest: (body) => ({ method: 'POST', path: '/v1/customer-sessions/', body }),
    parse: ({ body }) => ({
      url: z.object({ customer_portal_url: z.string() }).parse(body).customer_portal_url,
    }),
  }),
  'events.ingest': makeApiOperation({
    key: 'events.ingest',
    idempotent: true,
    response: 'json',
    input: z.object({ events: z.array(z.record(z.string(), z.unknown())) }),
    readError,
    toRequest: (body) => ({ method: 'POST', path: '/v1/events/ingest', body }),
    parse: () => undefined,
  }),
});
