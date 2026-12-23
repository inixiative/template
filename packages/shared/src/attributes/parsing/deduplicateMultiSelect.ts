/**
 * @atlas
 * @kind utils
 * @partOf primitive:shared
 * @uses none
 */
import { uniq } from 'es-toolkit';

/** Deduplicates and canonically sorts a multi-select string array for set-equality stability. */
export const deduplicateMultiSelect = (values: readonly string[]): string[] => uniq(values).sort();
