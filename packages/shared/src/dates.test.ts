/**
 * @atlas
 * @kind test
 * @partOf primitive:shared
 * @uses none
 */
import { expect, test } from 'bun:test';
import { makeDateDisplay } from '@template/shared/dates';

test('calendar dates stay put when an instant crosses midnight', () => {
  const west = makeDateDisplay('en-US', 'America/Los_Angeles');
  const east = makeDateDisplay('en-US', 'Asia/Tokyo');
  expect(west.calendarDate('2026-01-01')).toBe(east.calendarDate('2026-01-01'));
  expect(west.instant('2026-01-01T00:15:00Z')).toBe('12/31/2025');
  expect(east.instant('2026-01-01T00:15:00Z')).toBe('1/1/2026');
  expect(west.timestamp('2026-01-01T00:15:00Z')).toContain('4:15:00');
  expect(() => west.calendarDate('2026-02-30')).toThrow();
});
