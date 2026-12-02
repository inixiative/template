/**
 * @atlas
 * @kind test
 * @partOf feature:email
 * @uses none
 */
import { describe, expect, it } from 'bun:test';
import type { PreflightFinding } from '@template/email/preflight/types';
import { countPreflightSeverities } from '@template/ui/lib/email/countPreflightSeverities';
import { groupPreflightFindings } from '@template/ui/lib/email/groupPreflightFindings';
import { preflightLineLabel } from '@template/ui/lib/email/preflightLineLabel';
import type { PreflightFindingGroup } from '@template/ui/lib/email/preflightReportTypes';
import { preflightSummaryLabel } from '@template/ui/lib/email/preflightSummaryLabel';
import { renderWarningNoticeLabel } from '@template/ui/lib/email/renderWarningNoticeLabel';

const finding = (over: Partial<PreflightFinding> = {}): PreflightFinding => ({
  code: 'spam.trigger',
  severity: 'warning',
  message: '"act now" is a common spam-filter trigger.',
  ...over,
});

describe('groupPreflightFindings', () => {
  it('drops render warnings, which the render panel already shows', () => {
    const groups = groupPreflightFindings([
      finding({ code: 'render.warning', severity: 'error', message: 'empty each' }),
      finding(),
    ]);

    expect(groups.map((group) => group.code)).toEqual(['spam.trigger']);
  });

  it('collapses identical findings into one counted line', () => {
    const image = finding({
      code: 'image.alt.missing',
      message: 'An image has no alt text.',
      location: 'logo.png',
    });

    const groups = groupPreflightFindings([image, image]);

    expect(groups).toHaveLength(1);
    expect(groups[0]?.count).toBe(2);
    expect(preflightLineLabel(groups[0] as PreflightFindingGroup)).toBe(
      'An image has no alt text. (×2)',
    );
  });

  it('keeps findings with the same message but different locations apart', () => {
    const groups = groupPreflightFindings([
      finding({ location: 'subject' }),
      finding({ location: 'body' }),
    ]);

    expect(groups.map((group) => group.location)).toEqual(['subject', 'body']);
  });

  it('sorts errors above warnings and keeps server order within a severity', () => {
    const groups = groupPreflightFindings([
      finding({ code: 'preheader.missing', message: 'No preheader' }),
      finding({ code: 'token.unresolved', severity: 'error', message: '{{a}} does not resolve' }),
      finding({ code: 'unsubscribe.missing', message: 'No unsubscribe link' }),
      finding({ code: 'subject.missing', severity: 'error', message: 'No subject' }),
    ]);

    expect(groups.map((group) => group.code)).toEqual([
      'token.unresolved',
      'subject.missing',
      'preheader.missing',
      'unsubscribe.missing',
    ]);
  });
});

describe('countPreflightSeverities', () => {
  it('counts duplicates, not lines', () => {
    const image = finding({ code: 'image.alt.missing', message: 'no alt', location: 'logo.png' });
    const groups = groupPreflightFindings([
      image,
      image,
      finding({ code: 'subject.missing', severity: 'error', message: 'No subject' }),
    ]);

    expect(countPreflightSeverities(groups)).toEqual({ errors: 1, warnings: 2 });
  });
});

describe('preflightSummaryLabel', () => {
  it('pluralizes and drops the empty half', () => {
    expect(preflightSummaryLabel({ errors: 1, warnings: 3 })).toBe('1 error · 3 warnings');
    expect(preflightSummaryLabel({ errors: 0, warnings: 1 })).toBe('1 warning');
    expect(preflightSummaryLabel({ errors: 2, warnings: 0 })).toBe('2 errors');
  });
});

describe('renderWarningNoticeLabel', () => {
  it('pluralizes and says what the server did with them', () => {
    expect(renderWarningNoticeLabel(1)).toBe(
      '1 render warning above — preflight counts those as errors.',
    );
    expect(renderWarningNoticeLabel(3)).toBe(
      '3 render warnings above — preflight counts those as errors.',
    );
  });
});
