import { makeBearerClient, RESEND_API_URL } from '@inixiative/infra';

export const makeResendClient = (apiKey: string) =>
  makeBearerClient({ baseUrl: RESEND_API_URL, token: async () => apiKey });
