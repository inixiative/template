/**
 * @atlas
 * @kind registry
 * @partOf feature:webhooks, feature:integrations
 * @uses none
 */
import { integrationBaseUrlSchema } from '@inixiative/integrations/resources/integrationBaseUrlSchema';
import type { ModelName } from '@template/db';
import type { z } from 'zod';

export type PublicUrlEntry = {
  path: string;
  label: string;
  urlSchema?: z.ZodType<string>;
};

export const PublicUrlRegistry: Partial<Record<ModelName, PublicUrlEntry[]>> = {
  Integration: [
    { path: 'configuration.url', label: 'Integration URL', urlSchema: integrationBaseUrlSchema },
  ],
  WebhookSubscription: [{ path: 'url', label: 'Webhook URL' }],
};
