import { describe, expect, it } from 'bun:test';
import { lensFromOperation } from '@template/sdk/lenses/lensFromOperation';

describe('lensFromOperation', () => {
  it('resolves a readMany operation to its response component lens', () => {
    const lens = lensFromOperation('meReceivedManyInquiries');
    expect(lens.model).toBe('InquiryItem');
    const fields = lens.maps.sdk.models.InquiryItem.fields;
    expect(fields.createdAt).toMatchObject({ kind: 'scalar', type: 'DateTime', isList: false });
    expect(fields.status.kind).toBe('enum');
  });

  it('sent and received inquiries share the InquiryItem lens across endpoints', () => {
    const received = lensFromOperation('meReceivedManyInquiries');
    expect(lensFromOperation('organizationReceivedManyInquiries').model).toBe(received.model);
    expect(lensFromOperation('meSentManyInquiries').model).toBe(received.model);
    expect(lensFromOperation('meReadManyOrganizations').model).not.toBe(received.model);
  });

  it('unwraps a single-resource read (non-array data envelope)', () => {
    const lens = lensFromOperation('inquiryRead');
    expect(lens.model).toBe('InquiryItem');
    expect(lens.maps.sdk.models.InquiryItem.fields.sourceUser.kind).toBe('object');
  });

  it('renders Json columns as scalar Json and inline relations as child models', () => {
    const lens = lensFromOperation('adminInquiryReadMany');
    const fields = lens.maps.sdk.models.InquiryItem.fields;
    expect(fields.content).toMatchObject({ kind: 'scalar', type: 'Json' });
    expect(fields.sourceUser.kind).toBe('object');
    const sourceUser = fields.sourceUser.kind === 'object' ? fields.sourceUser.type : '';
    expect(lens.maps.sdk.models[sourceUser]?.fields.id).toMatchObject({
      kind: 'scalar',
      type: 'String',
    });
  });

  it('throws on an unknown operationId', () => {
    expect(() => lensFromOperation('nopeReadMany')).toThrow('unknown operationId');
  });
});
