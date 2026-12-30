import { describe, expect, it } from 'bun:test';
import { meReceivedManyInquiriesQueryKey, spaceReceivedManyInquiriesQueryKey } from '@template/sdk';
import {
  inquiryFilterFields,
  inquiryFiltersToSearchFields,
  queryKeysToInvalidateWhenTargetMutates,
} from '@template/ui/lib/inquiries/queryKeys';

describe('inquiryFiltersToSearchFields', () => {
  it('empty filters returns empty object', () => {
    expect(inquiryFiltersToSearchFields({})).toEqual({});
  });

  it('types filter serializes as in array', () => {
    const result = inquiryFiltersToSearchFields({ types: ['createSpace', 'transferSpace'] });
    expect(result.type).toEqual({ in: ['createSpace', 'transferSpace'] });
  });

  it('empty types array omits the filter', () => {
    const result = inquiryFiltersToSearchFields({ types: [] });
    expect(result).not.toHaveProperty('type');
  });

  it('statuses filter serializes as in array', () => {
    const result = inquiryFiltersToSearchFields({ statuses: ['sent', 'approved'] });
    expect(result.status).toEqual({ in: ['sent', 'approved'] });
  });

  it('includeExpired: true does not add expiresAt filter', () => {
    const result = inquiryFiltersToSearchFields({ includeExpired: true });
    expect(result).not.toHaveProperty('expiresAt');
  });

  it('combined filters emit all fields', () => {
    const now = new Date('2024-06-15T10:30:00.000Z');
    const result = inquiryFiltersToSearchFields(
      { types: ['createSpace'], statuses: ['sent'], includeExpired: false },
      now,
    );
    expect(result.type).toEqual({ in: ['createSpace'] });
    expect(result.status).toEqual({ in: ['sent'] });
    expect(result.expiresAt).toEqual({ gte: '2024-06-15T10:30:00.000Z' });
  });
});

describe('inquiryFilterFields', () => {
  it('returns both type and status fields when neither is page-bound', () => {
    expect(inquiryFilterFields().map(({ field }) => field)).toEqual(['type', 'status']);
    expect(inquiryFilterFields({ types: [], statuses: [] }).map(({ field }) => field)).toEqual([
      'type',
      'status',
    ]);
  });

  it('omits fields that are locked by page-level filters', () => {
    expect(inquiryFilterFields({ types: ['createSpace'] }).map(({ field }) => field)).toEqual([
      'status',
    ]);
    expect(inquiryFilterFields({ statuses: ['sent'] }).map(({ field }) => field)).toEqual(['type']);
    expect(inquiryFilterFields({ types: ['createSpace'], statuses: ['sent'] })).toEqual([]);
  });
});

it('refreshes the most specific receiving inbox for a permission request', () => {
  const request = {
    id: 'i',
    type: 'changeEntitlements' as const,
    updatedAt: '2026-12-11T09:00:00.000Z',
    sourceOrganizationId: null,
    sourceSpaceId: null,
    targetOrganizationId: 'o',
    targetSpaceId: 's',
  };
  const keys = queryKeysToInvalidateWhenTargetMutates.changeEntitlements;
  expect(keys(request)).toEqual([spaceReceivedManyInquiriesQueryKey({ path: { id: 's' } })]);
  expect(keys({ ...request, targetUserId: 'u' })).toEqual([meReceivedManyInquiriesQueryKey()]);
});
