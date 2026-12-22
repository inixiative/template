/**
 * @atlas
 * @kind utils
 * @partOf feature:email
 * @uses none
 */
import { PREFLIGHT_CODE, type SyncPreflightCheck } from '@template/email/preflight/types';
import { parse } from 'node-html-parser';

export const unsubscribeLinkPresent: SyncPreflightCheck = ({
  html,
  unsubscribeSeverity = 'warning',
}) =>
  parse(html)
    .querySelectorAll('a[href]')
    .some((anchor) => /unsubscribe/i.test(anchor.getAttribute('href') ?? ''))
    ? []
    : [
        {
          code: PREFLIGHT_CODE.unsubscribeMissing,
          severity: unsubscribeSeverity,
          message:
            'No unsubscribe link in the rendered body — link {{system.unsubscribeUrl}} or an unsubscribe page.',
          location: 'html',
        },
      ];
