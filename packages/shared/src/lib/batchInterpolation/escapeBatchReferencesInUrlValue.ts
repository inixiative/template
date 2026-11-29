/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared, primitive:batch
 * @uses none
 */
import { escapeBatchInterpolation } from '@template/shared/batchInterpolation/escapeBatchInterpolation';

const REFERENCE_WITH_LEADING_BACKSLASHES = /\\*<<\d+\.\d+\.[a-zA-Z0-9_.]+\\*>>/g;

// why: the server decodes only reference-shaped runs in a URL (decodePercentEncodedBatchReferences), so escaping any other bracket would reach the route as a backslash.
export const escapeBatchReferencesInUrlValue = (value: string): string =>
  value.replace(REFERENCE_WITH_LEADING_BACKSLASHES, escapeBatchInterpolation);
