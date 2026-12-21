import { describe, expect, it } from 'bun:test';
import { fieldsFromOpenApiOperation } from '@template/ui/lib/fieldsFromOpenApi';

describe('fieldsFromOpenApiOperation', () => {
  it('extracts scalar, list, json, and enum filters cleanly from regenerated OpenAPI', () => {
    const emailTemplates = fieldsFromOpenApiOperation('/api/admin/emailTemplate');
    expect(emailTemplates.searchableFields).toContain('componentSlugs');
    expect(emailTemplates.searchableFields).toContain('locale');
    expect(emailTemplates.enumFilters?.some((f) => f.field === 'kind' && f.values.length > 0)).toBe(
      true,
    );

    const contacts = fieldsFromOpenApiOperation('/api/admin/contact');
    expect(contacts.searchableFields).toContain('permissionRules');
    expect(contacts.searchableFields).toContain('acceptedKinds');
    expect(
      contacts.enumFilters?.some((f) => f.field === 'deliverability' && f.values.length > 0),
    ).toBe(true);
    expect(
      contacts.enumFilters?.some((f) => f.field === 'acceptedKinds' && f.values.length > 0),
    ).toBe(true);

    const settings = fieldsFromOpenApiOperation('/api/admin/setting');
    expect(settings.searchableFields).toContain('valueNumber');
  });
});
