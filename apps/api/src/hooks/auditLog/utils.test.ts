import { describe, expect, it } from 'bun:test';
import {
  buildContextFkFields,
  buildSubjectColumns,
  computeDiff,
  maskSensitiveAndOmitNoopFieldsForAudit,
} from '#/hooks/auditLog/utils';

describe('auditLog/utils', () => {
  describe('maskSensitiveAndOmitNoopFieldsForAudit', () => {
    it('removes User model-specific ignored fields', () => {
      const data = {
        id: '1',
        email: 'test@example.com',
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      };
      const result = maskSensitiveAndOmitNoopFieldsForAudit('User', data);
      expect(result).not.toHaveProperty('lastLoginAt');
      expect(result).not.toHaveProperty('updatedAt');
      expect(result).toHaveProperty('email', 'test@example.com');
    });

    it('masks sensitive Account fields', () => {
      const data = { id: '1', accountId: 'acc-1', password: 'secret', providerId: 'email' };
      const result = maskSensitiveAndOmitNoopFieldsForAudit('Account', data);
      expect(result.password).toBe('[MASKED]');
      expect(result.providerId).toBe('email');
    });
  });

  describe('buildSubjectColumns', () => {
    it.each([
      ['User', { id: 'user-123', email: 'test@example.com' }, { subjectUserId: 'user-123' }],
      ['Organization', { id: 'org-123', name: 'Acme' }, { subjectOrganizationId: 'org-123' }],
      [
        'Space',
        { id: 'space-123', name: 'My Space', organizationId: 'org-456' },
        { subjectSpaceId: 'space-123' },
      ],
      ['Token', { id: 'tok-123', name: 'API Key' }, { subjectTokenId: 'tok-123' }],
      ['Inquiry', { id: 'inq-123' }, { subjectInquiryId: 'inq-123' }],
      ['AuthProvider', { id: 'ap-123' }, { subjectAuthProviderId: 'ap-123' }],
      ['UnknownModel', { id: 'x-123' }, {}],
    ])('keys a %s by its own id only', (model, record, keys) => {
      expect(buildSubjectColumns(model, record)).toEqual({ subjectId: record.id, ...keys });
    });

    it('returns composite FK fields for OrganizationUser', () => {
      const record = { id: 'ou-123', organizationId: 'org-456', userId: 'user-789' };
      const result = buildSubjectColumns('OrganizationUser', record);
      expect(result).toEqual({
        subjectId: 'ou-123',
        subjectOrganizationId: 'org-456',
        subjectUserId: 'user-789',
      });
    });

    it('returns composite FK fields for SpaceUser', () => {
      const record = {
        id: 'su-123',
        organizationId: 'org-456',
        spaceId: 'space-789',
        userId: 'user-321',
      };
      const result = buildSubjectColumns('SpaceUser', record);
      expect(result).toEqual({
        subjectId: 'su-123',
        subjectOrganizationId: 'org-456',
        subjectSpaceId: 'space-789',
        subjectUserId: 'user-321',
      });
    });

    it('a gone subject keeps its dual id and drops its typed FK columns', () => {
      expect(buildSubjectColumns('Session', { id: 'sess-1' }, { withFkColumns: false })).toEqual({
        subjectId: 'sess-1',
      });
    });
  });

  describe('buildContextFkFields', () => {
    it('uses record.id as contextOrganizationId for Organization', () => {
      const result = buildContextFkFields('Organization', { id: 'org-123' });
      expect(result).toEqual({
        contextOrganizationId: 'org-123',
        contextSpaceId: null,
        contextUserId: null,
      });
    });

    it('uses organizationId plus record.id for Space', () => {
      const result = buildContextFkFields('Space', { id: 'space-123', organizationId: 'org-123' });
      expect(result).toEqual({
        contextOrganizationId: 'org-123',
        contextSpaceId: 'space-123',
        contextUserId: null,
      });
    });

    it('passes through organizationId and spaceId for composite members', () => {
      const result = buildContextFkFields('SpaceUser', {
        organizationId: 'org-123',
        spaceId: 'space-123',
        userId: 'user-123',
      });
      expect(result).toEqual({
        contextOrganizationId: 'org-123',
        contextSpaceId: 'space-123',
        contextUserId: 'user-123',
      });
    });
  });

  describe('computeDiff', () => {
    it('returns changed fields with before/after values', () => {
      const before = { id: '1', name: 'old-name', slug: 'old-slug', status: 'active' };
      const after = { id: '1', name: 'new-name', slug: 'new-slug', status: 'active' };
      const diff = computeDiff(before, after);
      expect(diff).toEqual({
        name: { before: 'old-name', after: 'new-name' },
        slug: { before: 'old-slug', after: 'new-slug' },
      });
    });

    it('handles added fields (present in after, absent in before)', () => {
      const before = { id: '1', name: 'test' };
      const after = { id: '1', name: 'test', description: 'new desc' };
      const diff = computeDiff(before, after);
      expect(diff.description).toEqual({ before: undefined, after: 'new desc' });
    });

    it('handles removed fields (present in before, absent in after)', () => {
      const before = { id: '1', name: 'test', description: 'old desc' };
      const after = { id: '1', name: 'test' };
      const diff = computeDiff(before, after);
      expect(diff.description).toEqual({ before: 'old desc', after: undefined });
    });

    it('uses deep equality for object fields', () => {
      const before = { id: '1', meta: { a: 1, b: 2 } };
      const after = { id: '1', meta: { a: 1, b: 2 } };
      const diff = computeDiff(before, after);
      expect(diff).toEqual({});
    });
  });
});
