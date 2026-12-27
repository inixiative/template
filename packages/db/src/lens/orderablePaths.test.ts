import { describe, expect, it } from 'bun:test';
import { isCursorOrderableField } from '@template/db/lens/isCursorOrderableField';
import { lensFor } from '@template/db/lens/lensFor';
import { orderablePaths } from '@template/db/lens/orderablePaths';

const inquiryLens = lensFor('Inquiry');
const userLens = lensFor('User');
const accountLens = lensFor('Account');

describe('orderablePaths', () => {
  describe('sensitive fields (registry-driven)', () => {
    it('omits sensitive fields from the sortable surface', () => {
      const paths = orderablePaths({ parent: accountLens });
      expect(paths).not.toContain('password');
      expect(paths).toContain('accountId');
    });
  });

  describe('orderable leaves', () => {
    it('includes scalar and enum leaves, excludes Json', () => {
      // content + resolution are Json (not orderable); type/status are enums; createdAt is a scalar.
      const paths = orderablePaths({
        parent: inquiryLens,
        root: { picks: ['type', 'status', 'content', 'createdAt'] },
      });
      expect(paths.sort()).toEqual(['createdAt', 'status', 'type']);
      expect(paths).not.toContain('content');
    });

    it('includes Boolean leaves', () => {
      const paths = orderablePaths({
        parent: userLens,
        root: { picks: ['name', 'emailVerified', 'platformRole'] },
      });
      expect(paths.sort()).toEqual(['emailVerified', 'name', 'platformRole']);
    });
  });

  describe('picks at root', () => {
    it('returns empty when picks is empty array', () => {
      const paths = orderablePaths({ parent: inquiryLens, root: { picks: [] } });
      expect(paths).toEqual([]);
    });
  });

  describe('omits at root', () => {
    it('returns scalar/enum fields except omitted (no picks → all scalars/enums)', () => {
      const paths = orderablePaths({ parent: userLens, root: { omits: ['platformRole'] } });
      expect(paths).not.toContain('platformRole');
      expect(paths).toContain('name');
      expect(paths).toContain('email');
    });
  });

  describe('relations declarations', () => {
    it('traverses to-one relations and prefixes paths', () => {
      const paths = orderablePaths({
        parent: inquiryLens,
        root: { picks: ['type'], relations: { sourceUser: { picks: ['name', 'email'] } } },
      });
      expect(paths.sort()).toEqual(['sourceUser.email', 'sourceUser.name', 'type']);
    });
  });

  describe('to-many edges', () => {
    it('excludes leaves reachable through a to-many relation (Prisma orderBy cannot sort by a to-many)', () => {
      const paths = orderablePaths({
        parent: userLens,
        root: { picks: ['name'], relations: { accounts: { picks: ['accountId'] } } },
      });
      expect(paths.sort()).toEqual(['name']);
    });
  });

  describe('empty narrowing (admin / open mode)', () => {
    it('no root narrowing → all scalar/enum fields on root model, no relations descended', () => {
      const paths = orderablePaths({ parent: inquiryLens });
      expect(paths.length).toBeGreaterThan(0);
      expect(paths.some((p) => p.includes('.'))).toBe(false);
      expect(paths).toContain('type');
      expect(paths).toContain('status');
    });
  });

  describe('cursor mode', () => {
    it('keeps only required root gt/lt-comparable scalar fields and excludes nested, nullable, enum, and boolean fields', () => {
      // Inquiry.expiresAt is nullable; sourceUser.name is nested; type/status are enums; createdAt is a required DateTime.
      const inquiryPaths = orderablePaths(
        {
          parent: inquiryLens,
          root: {
            picks: ['type', 'status', 'createdAt', 'expiresAt'],
            relations: { sourceUser: { picks: ['name', 'email'] } },
          },
        },
        { cursor: true },
      );
      expect(inquiryPaths).toEqual(['createdAt']);

      // User.emailVerified is Boolean (Prisma BoolFilter has no gt/lt); email is required String; name is nullable String.
      const userPaths = orderablePaths(
        {
          parent: userLens,
          root: { picks: ['email', 'name', 'emailVerified', 'platformRole'] },
        },
        { cursor: true },
      );
      expect(userPaths).toEqual(['email']);
    });

    it('rejects unknown scalar types and non-gt/lt kinds via json-rules operator catalog', () => {
      expect(
        isCursorOrderableField({
          kind: 'scalar',
          type: 'Unsupported',
          isRequired: true,
          isList: false,
        }),
      ).toBe(false);
      expect(
        isCursorOrderableField({
          kind: 'scalar',
          type: 'Boolean',
          isRequired: true,
          isList: false,
        }),
      ).toBe(false);
      expect(
        isCursorOrderableField({
          kind: 'scalar',
          type: 'DateTime',
          isRequired: true,
          isList: false,
        }),
      ).toBe(true);
    });
  });
});
