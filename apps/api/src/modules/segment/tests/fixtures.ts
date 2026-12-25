import { Operator } from '@inixiative/json-rules';
import { db } from '@template/db';

export const acmeEmailDomainRule = {
  field: 'customerUser.email',
  operator: Operator.endsWith,
  value: '@acme.test',
};

export const membersOf = (segmentId: string) => ({
  field: 'segmentMembers',
  arrayOperator: 'any',
  condition: { field: 'segment.id', operator: Operator.equals, value: segmentId },
});

export const segmentMemberCustomerRelationshipIds = async (segmentId: string): Promise<string[]> =>
  (await db.segmentMember.findMany({ where: { segmentId } }))
    .map((member) => member.customerRelationshipId)
    .sort();
