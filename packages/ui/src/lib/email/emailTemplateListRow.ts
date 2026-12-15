/**
 * @atlas
 * @kind type
 * @partOf feature:email
 * @uses primitive:sdk
 */
import type { MeReadManyEmailTemplatesResponse } from '@template/sdk';

export type EmailTemplateListRow = MeReadManyEmailTemplatesResponse['data'][number];
