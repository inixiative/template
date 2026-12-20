import { describe, expect, it } from 'bun:test';
import { normalizeEmail } from '@template/shared/utils';

describe('normalizeEmail', () => {
  it('lowercases and trims surrounding whitespace', () => {
    expect(normalizeEmail('  User.Name+Tag@Example.COM \t\n')).toBe('user.name+tag@example.com');
  });

  it('returns already-normalized emails unchanged', () => {
    expect(normalizeEmail('alice@example.com')).toBe('alice@example.com');
  });
});
