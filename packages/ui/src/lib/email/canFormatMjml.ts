/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { formatObstruction } from '@template/ui/lib/email/formatObstruction';

export const canFormatMjml = (source: string): boolean => formatObstruction(source) === undefined;
