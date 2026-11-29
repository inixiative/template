import { CLOUDFLARE_API_URL, makeBearerClient } from '@inixiative/infra';

export const makeCloudflareClient = (apiToken: string) =>
  makeBearerClient({ baseUrl: CLOUDFLARE_API_URL, token: async () => apiToken });
