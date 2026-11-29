import { ApiError } from '@inixiative/api-client';

export const errorMessage = (error: unknown, fallback = 'Unknown error'): string => {
  if (error instanceof ApiError)
    return error.detail ? `${error.code}: ${error.detail}` : error.code;
  if (error instanceof Error) return error.message;
  return fallback;
};
