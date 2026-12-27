/**
 * @atlas
 * @kind test
 * @partOf primitive:ui
 * @uses none
 */
import { expect, test } from 'bun:test';
import { formatLocalDate } from '@template/ui/lib/formatLocalDate';

test('a timestamp near midnight uses the local day, as a Date or an offset string', () => {
  const instant = new Date('2026-01-01T00:30:00Z');
  const localDay = instant.toLocaleDateString();
  expect(formatLocalDate(instant)).toBe(localDay);
  expect(formatLocalDate('2025-12-31T16:30:00-08:00')).toBe(localDay);
});

test('a malformed timestamp keeps the native date label instead of throwing during render', () => {
  expect(formatLocalDate('invalid')).toBe(new Date('invalid').toLocaleDateString());
});
