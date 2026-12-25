/**
 * @atlas
 * @kind constant
 * @partOf primitive:routeTemplates
 * @uses primitive:shared
 */
import { z } from '@hono/zod-openapi';
import { type ErrorLabel, type Guidance, HTTP_ERROR_MAP } from '@template/shared/errors';
import { uniqMap } from '@template/shared/utils/uniqMap';
import { keyBy, mapValues } from 'es-toolkit';

const errorMetas = Object.values(HTTP_ERROR_MAP);
const errorLabels: ErrorLabel[] = uniqMap(errorMetas, (meta) => meta.label);
const guidances: Guidance[] = uniqMap(errorMetas, (meta) => meta.guidance);

const errorDescriptions = [
  { code: 400, description: 'Bad Request' },
  { code: 401, description: 'Unauthorized' },
  { code: 403, description: 'Forbidden' },
  { code: 404, description: 'Not Found' },
  { code: 405, description: 'Method Not Allowed' },
  { code: 409, description: 'Conflict' },
  { code: 410, description: 'Gone' },
  { code: 413, description: 'Payload Too Large' },
  { code: 415, description: 'Unsupported Media Type' },
  { code: 422, description: 'Unprocessable Entity' },
  { code: 429, description: 'Too Many Requests' },
  { code: 500, description: 'Internal Server Error' },
  { code: 502, description: 'Bad Gateway' },
  { code: 503, description: 'Service Unavailable' },
  { code: 504, description: 'Gateway Timeout' },
] as const;

type ErrorStatusCode = (typeof errorDescriptions)[number]['code'];

export const errorSchema = z
  .object({
    error: z.enum(errorLabels),
    message: z.string(),
    guidance: z.enum(guidances),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
    details: z.array(z.record(z.string(), z.unknown())).optional(),
    requestId: z.string(),
  })
  .openapi('Error');

type ErrorResponseEntry = {
  content: {
    'application/json': {
      schema: typeof errorSchema;
    };
  };
  description: string;
};

export const errorResponses = mapValues(
  keyBy(errorDescriptions, (item) => item.code),
  ({ description }) => ({
    content: {
      'application/json': {
        schema: errorSchema,
      },
    },
    description,
  }),
) as Record<ErrorStatusCode, ErrorResponseEntry>;
